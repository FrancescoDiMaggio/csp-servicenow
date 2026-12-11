// POST /crafts/commit: the only write path for crafts. Follows the 7-step algorithm of
// docs/rest-contract.md. The commit point is the insert of index_ver(craft, seq+1), whose
// unique index (craft, seq) provides compare-and-set semantics.
import { gs, GlideRecord, GlideSysAttachment } from '@servicenow/glide'
import { badParams, describe, fail, invalid, requireString } from './errors.js'
import { requireStoreAccess } from './access.js'
import {
    CRAFT_MD_FILE,
    MANIFEST_FILE,
    T_ASSET,
    T_CRAFT,
    T_INDEX_VER,
    T_REVISION,
    craftRow,
    currentIndexVer,
    findCraft,
    findRevision,
    flag
} from './crafts.js'
import { attachmentSize, deleteAttachmentsOf, findAttachment, sha256OfAttachment, writeAttachment } from './digest.js'
import { validateStorePath } from './stores.js'
import { T_UPLOAD, checkUploadForAsset, consumeUpload } from './uploads.js'
import { b64Decode, b64Size, isBase64, isDigest, isHex256, isPlainObject, sha256Bytes, sha256Utf8, utf8Decode } from './util.js'

const OPERATIONS = ['publish', 'update', 'deprecate', 'undeprecate', 'revoke', 'unrevoke', 'delete', 'delete_revision']
const ISO_MS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/

// ---------------------------------------------------------------------------
// Step 2 helpers: payload integrity (no table access)

function parseIndex(params, craftId, op) {
    if (!isDigest(params.index_digest)) {
        return badParams('"index_digest" must be sha256:<64 hex>', '/index_digest')
    }
    requireString(params, 'index_json')
    requireString(params, 'updated_at')
    if (!ISO_MS.test(params.updated_at)) {
        return invalid('invalid_data', 'updated_at must be an ISO timestamp with milliseconds (Z)', '/updated_at')
    }
    if (sha256Utf8(params.index_json) !== params.index_digest.substring(7)) {
        return invalid('invalid_data', 'sha256(index_json) does not match index_digest', '/index_digest')
    }
    let index
    try {
        index = JSON.parse(params.index_json)
    } catch (e) {
        return invalid('invalid_data', 'index_json is not valid JSON', '/index_json')
    }
    if (!isPlainObject(index) || index.id !== craftId) {
        return invalid('invalid_data', 'index id does not match craft_id', '/index_json')
    }
    if (index.updated_at !== params.updated_at) {
        return invalid('invalid_data', 'index updated_at does not match updated_at', '/updated_at')
    }
    if (op === 'delete') {
        if (!isPlainObject(index.deleted) || index.default_revision_digest !== undefined) {
            return invalid('invalid_data', 'delete requires a tombstone index', '/index_json')
        }
    } else {
        if (index.deleted !== undefined || !isDigest(index.default_revision_digest) || !isPlainObject(index.revisions)) {
            return invalid('invalid_data', 'index must have default_revision_digest and revisions', '/index_json')
        }
    }
    return index
}

// Validates the incoming revision against its own manifest. Does not touch tables.
// Returns {digest, hex, manifestB64, manifestBytes, manifest, craftMdB64, frontmatter, assets}.
function parseRevision(rev) {
    if (!isPlainObject(rev)) {
        return invalid('invalid_data', 'revision is required for publish/update', '/revision')
    }
    if (!isDigest(rev.digest)) {
        return invalid('invalid_data', 'revision.digest must be sha256:<64 hex>', '/revision/digest')
    }
    if (!isBase64(rev.manifest_b64) || !isBase64(rev.craft_md_b64)) {
        return invalid('invalid_data', 'manifest_b64 and craft_md_b64 must be base64', '/revision')
    }
    const hex = rev.digest.substring(7)
    const manifestBytes = b64Decode(rev.manifest_b64)
    if (sha256Bytes(manifestBytes) !== hex) {
        return fail(1006, 'manifest_digest_mismatch', 'sha256(manifest) does not match revision.digest', '/revision/digest')
    }
    let manifest
    try {
        manifest = JSON.parse(utf8Decode(manifestBytes))
    } catch (e) {
        return invalid('invalid_data', 'manifest is not valid JSON', '/revision/manifest_b64')
    }
    const doc = isPlainObject(manifest) ? manifest.craft_document : null
    if (!isPlainObject(doc) || !isHex256(doc.sha256) || doc.size !== b64Size(rev.craft_md_b64)) {
        return fail(1006, 'file_mismatch', 'craft_document does not match CRAFT.md', '/revision/craft_md_b64')
    }
    let frontmatter
    try {
        frontmatter = JSON.parse(String(rev.frontmatter_json))
    } catch (e) {
        return invalid('invalid_data', 'frontmatter_json is not valid JSON', '/revision/frontmatter_json')
    }
    if (!isPlainObject(frontmatter)) {
        return invalid('invalid_data', 'frontmatter_json must be a JSON object', '/revision/frontmatter_json')
    }
    const sent = Array.isArray(rev.assets) ? rev.assets : rev.assets === undefined ? [] : null
    if (sent === null) {
        return invalid('invalid_data', 'assets must be an array', '/revision/assets')
    }
    const declared = manifest.assets === undefined ? {} : manifest.assets
    if (!isPlainObject(declared)) {
        return invalid('invalid_data', 'manifest assets must be an object', '/revision/manifest_b64')
    }
    const seen = {}
    for (let i = 0; i < sent.length; i++) {
        const a = sent[i]
        const where = '/revision/assets/' + i
        if (!isPlainObject(a) || typeof a.path !== 'string' || a.path.length === 0) {
            return invalid('invalid_data', 'asset needs a path', where)
        }
        // Content comes either inline (b64) or from a completed upload (upload_id), never both.
        const uploaded = a.upload_id !== undefined
        if (uploaded ? a.b64 !== undefined || typeof a.size !== 'number' : !isBase64(a.b64)) {
            return invalid('invalid_data', 'asset needs base64 content or an upload_id with size', where)
        }
        const d = declared[a.path]
        if (seen[a.path] || !isPlainObject(d)) {
            return fail(1006, 'file_mismatch', 'asset not declared in manifest (or duplicated): ' + a.path, where)
        }
        seen[a.path] = true
        const size = uploaded ? a.size : b64Size(a.b64)
        if (
            !isHex256(a.sha256) ||
            a.sha256 !== d.sha256 ||
            a.size !== d.size ||
            size !== d.size ||
            Boolean(a.executable) !== Boolean(d.executable) ||
            String(a.media_type) !== String(d.media_type)
        ) {
            return fail(1006, 'file_mismatch', 'asset does not match manifest: ' + a.path, where)
        }
    }
    for (const p in declared) {
        if (!seen[p]) {
            return fail(1006, 'file_mismatch', 'manifest asset not sent: ' + p, '/revision/assets')
        }
    }
    return {
        digest: rev.digest,
        hex: hex,
        manifestB64: rev.manifest_b64,
        manifestSize: manifestBytes.length,
        manifest: manifest,
        craftMdB64: rev.craft_md_b64,
        frontmatter: frontmatter,
        frontmatterJson: rev.frontmatter_json,
        assets: sent
    }
}

// ---------------------------------------------------------------------------
// Revision storage

export function purgeRevision(revGr) {
    const revId = String(revGr.getUniqueValue())
    const assets = new GlideRecord(T_ASSET)
    assets.addQuery('revision', revId)
    assets.query()
    while (assets.next()) {
        deleteAttachmentsOf(T_ASSET, String(assets.getUniqueValue()))
        assets.deleteRecord()
    }
    deleteAttachmentsOf(T_REVISION, revId)
    revGr.deleteRecord()
}

function purgeRevisionById(revId) {
    const gr = new GlideRecord(T_REVISION)
    if (gr.get(revId)) {
        purgeRevision(gr)
    }
}

// Stores one file as attachment and re-hashes the stored bytes. Returns an error spec or null.
function storeAndVerify(recordTable, recordGr, fileName, contentType, b64, sha, size) {
    const attId = writeAttachment(recordGr, fileName, contentType, b64)
    if (!attId) {
        return { code: 1009, reason: 'unavailable', message: 'Could not store attachment ' + fileName }
    }
    const att = findAttachment(recordTable, String(recordGr.getUniqueValue()), fileName)
    if (sha256OfAttachment(attId) !== sha || !att || attachmentSize(att) !== size) {
        return { code: 1006, reason: 'file_mismatch', message: 'Stored bytes of ' + fileName + ' do not match declared sha256/size' }
    }
    return null
}

// Copies the final attachment of a completed upload onto the asset record and re-hashes it.
// The upload row holds exactly one attachment (parts are deleted by uploads/complete).
function copyUploadAndVerify(assetGr, a) {
    const assetId = String(assetGr.getUniqueValue())
    new GlideSysAttachment().copy(T_UPLOAD, a.uploadSysId, T_ASSET, assetId)
    const att = findAttachment(T_ASSET, assetId, a.sha256)
    if (!att) {
        return { code: 1009, reason: 'unavailable', message: 'Could not copy the upload onto asset ' + a.path }
    }
    if (sha256OfAttachment(String(att.getUniqueValue())) !== a.sha256 || attachmentSize(att) !== a.size) {
        return { code: 1006, reason: 'file_mismatch', message: 'Stored bytes of ' + a.path + ' do not match declared sha256/size' }
    }
    return null
}

function assetCount(revId) {
    const gr = new GlideRecord(T_ASSET)
    gr.addQuery('revision', revId)
    gr.query()
    return gr.getRowCount()
}

// Step 5: idempotent insert of the revision with manifest, CRAFT.md and assets.
function ensureRevision(craft, r, entry) {
    const craftId = String(craft.getUniqueValue())
    let existing = findRevision(craftId, r.digest)
    if (existing) {
        const complete =
            !flag(existing, 'deleted') &&
            findAttachment(T_REVISION, String(existing.getUniqueValue()), MANIFEST_FILE) &&
            findAttachment(T_REVISION, String(existing.getUniqueValue()), CRAFT_MD_FILE) &&
            assetCount(String(existing.getUniqueValue())) === r.assets.length
        if (complete) {
            return existing
        }
        purgeRevision(existing)
        existing = null
    }
    const rev = new GlideRecord(T_REVISION)
    rev.initialize()
    rev.setValue('craft', craftId)
    rev.setValue('digest', r.digest)
    rev.setValue('published_at', String(entry.published_at || ''))
    rev.setValue('published_by', String(entry.by || ''))
    rev.setValue('source', String(entry.source || ''))
    rev.setValue('revoked', false)
    rev.setValue('deleted', false)
    rev.setValue('craft_name', String(r.frontmatter.name || '').substring(0, 255))
    rev.setValue('craft_description', String(r.frontmatter.description || '').substring(0, 4000))
    rev.setValue('frontmatter_json', r.frontmatterJson)
    rev.setValue('manifest_size', r.manifestSize)
    let id = null
    try {
        id = rev.insert()
    } catch (e) {
        id = null
    }
    if (!id) {
        if (findRevision(craftId, r.digest)) {
            return fail(1009, 'unavailable', 'Revision is being written by a concurrent request, retry')
        }
        return fail(1009, 'unavailable', 'Could not store the revision')
    }
    const created = findRevision(craftId, r.digest)
    const problems = []
    let err = storeAndVerify(T_REVISION, created, MANIFEST_FILE, 'application/json', r.manifestB64, r.hex, r.manifestSize)
    if (err) {
        err.reason = err.code === 1006 ? 'manifest_digest_mismatch' : err.reason
        problems.push(err)
    }
    if (!problems.length) {
        err = storeAndVerify(T_REVISION, created, CRAFT_MD_FILE, 'text/markdown', r.craftMdB64, r.manifest.craft_document.sha256, r.manifest.craft_document.size)
        if (err) problems.push(err)
    }
    for (let i = 0; i < r.assets.length && !problems.length; i++) {
        const a = r.assets[i]
        const asset = new GlideRecord(T_ASSET)
        asset.initialize()
        asset.setValue('revision', String(created.getUniqueValue()))
        asset.setValue('path', a.path)
        asset.setValue('path_hash', sha256Utf8(a.path))
        asset.setValue('sha256', a.sha256)
        asset.setValue('size', a.size)
        asset.setValue('media_type', String(a.media_type))
        asset.setValue('executable', Boolean(a.executable))
        const assetId = asset.insert()
        if (!assetId) {
            problems.push({ code: 1009, reason: 'unavailable', message: 'Could not store asset ' + a.path })
            break
        }
        asset.get(assetId)
        // No file extension: with glide.security.file.mime_type.validation on, a sniffed
        // content type that disagrees with the extension (e.g. text in '<sha>.bin') aborts
        // the transaction with an HTML 503. Asset bytes are opaque, so store them nameless.
        err = a.upload_id
            ? copyUploadAndVerify(asset, a)
            : storeAndVerify(T_ASSET, asset, a.sha256, 'application/octet-stream', a.b64, a.sha256, a.size)
        if (err) {
            err.parameter = '/revision/assets/' + i
            problems.push(err)
        }
    }
    if (problems.length) {
        purgeRevisionById(String(created.getUniqueValue()))
        return fail(problems[0].code, problems[0].reason, problems[0].message, problems[0].parameter)
    }
    return created
}

function ensureCraft(storeId, craftId) {
    let craft = findCraft(storeId, craftId)
    if (craft) {
        return { craft: craft, created: false }
    }
    craft = new GlideRecord(T_CRAFT)
    craft.initialize()
    craft.setValue('store', storeId)
    craft.setValue('craft_id', craftId)
    craft.setValue('current_index_seq', 0)
    craft.setValue('deprecated', false)
    craft.setValue('deleted', false)
    let id = null
    try {
        id = craft.insert()
    } catch (e) {
        id = null
    }
    const found = findCraft(storeId, craftId)
    if (!found) {
        return fail(1009, 'unavailable', 'Could not create the craft')
    }
    return { craft: found, created: !!id }
}

// ---------------------------------------------------------------------------
// Step 6/7 helpers

function defaultRevisionName(craftSysId, digest) {
    const rev = findRevision(craftSysId, digest)
    return rev ? String(rev.getValue('craft_name') || '') : null
}

function refreshCache(craft, iv, index) {
    const c = new GlideRecord(T_CRAFT)
    if (!c.get(String(craft.getUniqueValue()))) {
        return
    }
    c.setValue('current_index_seq', parseInt(String(iv.getValue('seq')), 10))
    c.setValue('index_json', String(iv.getValue('index_json')))
    c.setValue('index_digest', String(iv.getValue('index_digest')))
    c.setValue('updated_at', String(iv.getValue('updated_at')))
    c.setValue('deprecated', !!index.deprecated)
    c.setValue('deleted', !!index.deleted)
    if (!index.deleted) {
        const name = defaultRevisionName(String(craft.getUniqueValue()), index.default_revision_digest)
        if (name !== null) {
            c.setValue('name', name)
            c.setValue('sort_key', name.toLowerCase().substring(0, 400))
        }
    }
    c.update()
}

function syncRevisionFlags(craftSysId, index) {
    const revisions = isPlainObject(index.revisions) ? index.revisions : {}
    for (const digest in revisions) {
        const rev = findRevision(craftSysId, digest)
        if (!rev) continue
        const revoked = !!revisions[digest].revoked
        const deleted = !!revisions[digest].deleted
        if (flag(rev, 'revoked') !== revoked || flag(rev, 'deleted') !== deleted) {
            rev.setValue('revoked', revoked)
            rev.setValue('deleted', deleted)
            rev.update()
        }
    }
}

function cleanup(craft, op, params, newSeq) {
    const craftSysId = String(craft.getUniqueValue())
    if (op === 'delete') {
        const all = new GlideRecord(T_REVISION)
        all.addQuery('craft', craftSysId)
        all.query()
        while (all.next()) {
            purgeRevision(all)
        }
        const old = new GlideRecord(T_INDEX_VER)
        old.addQuery('craft', craftSysId)
        old.addQuery('seq', '<', newSeq)
        old.deleteMultiple()
    } else if (Array.isArray(params.delete_revisions)) {
        for (let i = 0; i < params.delete_revisions.length; i++) {
            const rev = findRevision(craftSysId, params.delete_revisions[i])
            if (rev) purgeRevision(rev)
        }
    }
}

// ---------------------------------------------------------------------------

export function commit(params) {
    const path = validateStorePath(params.store_path)
    const craftId = requireString(params, 'craft_id')
    const op = params.operation
    if (OPERATIONS.indexOf(op) < 0) {
        return invalid('invalid_data', 'unknown operation', '/operation')
    }
    if (craftId.length > 64) {
        return invalid('invalid_data', 'craft_id too long', '/craft_id')
    }
    const withRevision = op === 'publish' || op === 'update'
    if (op === 'publish') {
        if (params.expected_index_digest !== null && params.expected_index_digest !== undefined) {
            return invalid('invalid_data', 'expected_index_digest must be null for publish', '/expected_index_digest')
        }
    } else if (!isDigest(params.expected_index_digest)) {
        return invalid('invalid_data', 'expected_index_digest is required', '/expected_index_digest')
    }
    const toDelete = params.delete_revisions === undefined || params.delete_revisions === null ? [] : params.delete_revisions
    if (!Array.isArray(toDelete) || !toDelete.every(isDigest)) {
        return invalid('invalid_data', 'delete_revisions must be an array of digests', '/delete_revisions')
    }
    if (toDelete.length && op !== 'delete' && op !== 'delete_revision') {
        return invalid('invalid_data', 'delete_revisions not allowed for this operation', '/delete_revisions')
    }
    if (op === 'delete_revision' && !toDelete.length) {
        return invalid('invalid_data', 'delete_revisions is required', '/delete_revisions')
    }
    if (!withRevision && params.revision !== undefined && params.revision !== null) {
        return invalid('invalid_data', 'revision not allowed for this operation', '/revision')
    }

    // 1. Access
    const access = requireStoreAccess(path, op === 'delete' || op === 'delete_revision' ? 'admin' : 'write')
    const storeId = String(access.store.getUniqueValue())

    // 2. Integrity (payload only; stored bytes are re-hashed in step 5)
    const index = parseIndex(params, craftId, op)
    const incoming = withRevision ? parseRevision(params.revision) : null
    if (incoming) {
        for (let i = 0; i < incoming.assets.length; i++) {
            const a = incoming.assets[i]
            if (a.upload_id !== undefined) {
                a.uploadSysId = checkUploadForAsset(a, '/revision/assets/' + i)
            }
        }
    }
    if (incoming && !isPlainObject(index.revisions[incoming.digest])) {
        return invalid('invalid_data', 'incoming revision is not listed in the index', '/index_json')
    }
    if (op === 'delete_revision') {
        for (let i = 0; i < toDelete.length; i++) {
            const e = index.revisions[toDelete[i]]
            if (!isPlainObject(e) || !isPlainObject(e.deleted) || toDelete[i] === index.default_revision_digest) {
                return invalid('invalid_data', 'delete_revisions must be marked deleted in the index', '/delete_revisions')
            }
        }
    }

    // 4a. Current index
    let craft = findCraft(storeId, craftId)
    const current = craft ? currentIndexVer(String(craft.getUniqueValue())) : null
    let currentIndex = null
    if (current) {
        try {
            currentIndex = JSON.parse(String(current.getValue('index_json')))
        } catch (e) {
            return fail(1008, 'invalid_stored_data', 'Stored index is not valid JSON')
        }
    }

    // 3. Coherence: referenced revisions must exist (deleted entries are exempt)
    if (op !== 'delete') {
        const craftSysId = craft ? String(craft.getUniqueValue()) : ''
        const refs = {}
        refs[index.default_revision_digest] = true
        for (const d in index.revisions) {
            if (!isDigest(d) || !isPlainObject(index.revisions[d])) {
                return invalid('invalid_data', 'invalid revisions entry', '/index_json')
            }
            if (!index.revisions[d].deleted) refs[d] = true
        }
        if (isPlainObject(index.revisions[index.default_revision_digest]) && index.revisions[index.default_revision_digest].deleted) {
            return invalid('invalid_data', 'default revision cannot be deleted', '/index_json')
        }
        for (const d in refs) {
            if (incoming && d === incoming.digest) continue
            const rev = craftSysId ? findRevision(craftSysId, d) : null
            if (!rev || flag(rev, 'deleted')) {
                return invalid('invalid_data', 'index references a missing revision: ' + d, '/index_json')
            }
        }
    }

    // 4. CAS
    if (op === 'publish') {
        if (current) {
            return fail(1002, 'already_exists', 'Craft already exists', '/craft_id')
        }
    } else {
        if (!current || (currentIndex && currentIndex.deleted)) {
            return fail(1001, 'not_found', 'Craft not found', '/craft_id')
        }
        if (String(current.getValue('index_digest')) !== params.expected_index_digest) {
            return fail(1007, 'precondition_failed', 'Index changed concurrently', '/expected_index_digest')
        }
    }
    if (current && !(params.updated_at > String(current.getValue('updated_at')))) {
        return invalid('invalid_data', 'updated_at must be greater than the current one', '/updated_at')
    }

    // 5. Revision before commit
    let craftCreated = false
    if (op === 'publish') {
        const ensured = ensureCraft(storeId, craftId)
        craft = ensured.craft
        craftCreated = ensured.created
    }
    if (incoming) {
        try {
            ensureRevision(craft, incoming, index.revisions[incoming.digest])
        } catch (e) {
            if (craftCreated) {
                deleteCraftIfEmpty(craft)
            }
            throw e
        }
    }

    // 6. Commit point
    const newSeq = current ? parseInt(String(current.getValue('seq')), 10) + 1 : 1
    const iv = new GlideRecord(T_INDEX_VER)
    iv.initialize()
    iv.setValue('craft', String(craft.getUniqueValue()))
    iv.setValue('seq', newSeq)
    iv.setValue('index_json', params.index_json)
    iv.setValue('index_digest', params.index_digest)
    iv.setValue('updated_at', params.updated_at)
    let ivId = null
    try {
        ivId = iv.insert()
    } catch (e) {
        ivId = null
    }
    if (!ivId) {
        const latest = currentIndexVer(String(craft.getUniqueValue()))
        const latestSeq = latest ? parseInt(String(latest.getValue('seq')), 10) : 0
        if (latestSeq >= newSeq) {
            return fail(1007, 'precondition_failed', 'Concurrent write detected', '/expected_index_digest')
        }
        return fail(1009, 'unavailable', 'Could not commit the new index')
    }
    const committed = currentIndexVer(String(craft.getUniqueValue()))

    // After the commit point: best effort. Readers use the max seq row, so a failure
    // here only leaves a stale cache or garbage, never an inconsistent view.
    try {
        refreshCache(craft, committed, index)
        syncRevisionFlags(String(craft.getUniqueValue()), index)
        // 7. Cleanup
        cleanup(craft, op, { delete_revisions: toDelete }, newSeq)
        if (incoming) {
            for (let i = 0; i < incoming.assets.length; i++) {
                if (incoming.assets[i].uploadSysId) consumeUpload(incoming.assets[i].uploadSysId)
            }
        }
    } catch (e) {
        gs.warn('[x_snc_csp_store] post-commit step failed for ' + craftId + ': ' + describe(e))
    }

    const fresh = findCraft(storeId, craftId)
    return { craft: craftRow(fresh, currentIndexVer(String(fresh.getUniqueValue()))) }
}

function deleteCraftIfEmpty(craft) {
    if (!currentIndexVer(String(craft.getUniqueValue()))) {
        const revs = new GlideRecord(T_REVISION)
        revs.addQuery('craft', String(craft.getUniqueValue()))
        revs.query()
        while (revs.next()) {
            purgeRevision(revs)
        }
        craft.deleteRecord()
    }
}
