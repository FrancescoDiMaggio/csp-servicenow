// Craft reads: list, get and revision files. Reads always use the index_ver row with the
// highest seq (authoritative); the denormalized craft columns are only a cache.
import { GlideRecord } from '@servicenow/glide'
import { badParams, fail, notFound, requireString } from './errors.js'
import { requireStoreAccess } from './access.js'
import { attachmentSize, findAttachment, readBase64, sha256OfAttachment } from './digest.js'
import { browserUrl, limits, validateStorePath } from './stores.js'
import { recordUsage } from './usage.js'
import { b64Decode, cleanB64, isDigest, sha256Utf8, utf8Decode } from './util.js'

export const T_CRAFT = 'x_snc_csp_store_craft'
export const T_INDEX_VER = 'x_snc_csp_store_index_ver'
export const T_REVISION = 'x_snc_csp_store_revision'
export const T_ASSET = 'x_snc_csp_store_asset'

export const MANIFEST_FILE = 'craft_manifest.json'
export const CRAFT_MD_FILE = 'CRAFT.md'

export function flag(gr, field) {
    const v = String(gr.getValue(field))
    return v === '1' || v === 'true'
}

export function findCraft(storeId, craftId) {
    const gr = new GlideRecord(T_CRAFT)
    gr.addQuery('store', storeId)
    gr.addQuery('craft_id', craftId)
    gr.setLimit(1)
    gr.query()
    return gr.next() ? gr : null
}

// Current (max seq) index row of a craft, or null.
export function currentIndexVer(craftSysId) {
    const gr = new GlideRecord(T_INDEX_VER)
    gr.addQuery('craft', craftSysId)
    gr.orderByDesc('seq')
    gr.setLimit(1)
    gr.query()
    return gr.next() ? gr : null
}

export function findRevision(craftSysId, digest) {
    const gr = new GlideRecord(T_REVISION)
    gr.addQuery('craft', craftSysId)
    gr.addQuery('digest', digest)
    gr.setLimit(1)
    gr.query()
    return gr.next() ? gr : null
}

function stored(message) {
    return fail(1008, 'invalid_stored_data', message)
}

export function craftRow(craftGr, ivGr) {
    const indexJson = String(ivGr.getValue('index_json'))
    let index
    try {
        index = JSON.parse(indexJson)
    } catch (e) {
        return stored('Stored index of ' + craftGr.getValue('craft_id') + ' is not valid JSON')
    }
    const deleted = !!index.deleted
    let defaultRevision = null
    if (!deleted) {
        const digest = index.default_revision_digest
        const rev = findRevision(String(craftGr.getUniqueValue()), digest)
        if (!rev) {
            return stored('Default revision of ' + craftGr.getValue('craft_id') + ' is missing')
        }
        const entry = (index.revisions && index.revisions[digest]) || {}
        defaultRevision = {
            digest: digest,
            frontmatter_json: String(rev.getValue('frontmatter_json') || ''),
            revoked: !!entry.revoked
        }
    }
    return {
        craft_id: String(craftGr.getValue('craft_id')),
        seq: parseInt(String(ivGr.getValue('seq')), 10),
        index_json: indexJson,
        index_digest: String(ivGr.getValue('index_digest')),
        deleted: deleted,
        updated_at: String(ivGr.getValue('updated_at')),
        default_revision: defaultRevision,
        browser_url: browserUrl(T_CRAFT, String(craftGr.getUniqueValue()))
    }
}

export function listCrafts(params) {
    const path = validateStorePath(params.store_path)
    const access = requireStoreAccess(path, 'read')
    const storeId = String(access.store.getUniqueValue())
    let offset = typeof params.offset === 'number' ? Math.floor(params.offset) : 0
    let limit = typeof params.limit === 'number' ? Math.floor(params.limit) : 1000
    if (offset < 0) {
        offset = 0
    }
    if (!(limit > 0) || limit > 1000) {
        limit = 1000
    }
    const includeDeleted = params.include_deleted === true

    const gr = new GlideRecord(T_CRAFT)
    gr.addQuery('store', storeId)
    gr.addQuery('current_index_seq', '>', 0)
    if (!includeDeleted) {
        gr.addQuery('deleted', false)
    }
    gr.orderBy('sort_key')
    gr.orderBy('craft_id')
    gr.query()
    const total = gr.getRowCount()
    gr.chooseWindow(offset, offset + limit)
    gr.query()
    const crafts = []
    while (gr.next()) {
        const iv = currentIndexVer(String(gr.getUniqueValue()))
        if (iv) {
            crafts.push(craftRow(gr, iv))
        }
    }
    return { crafts: crafts, total: total }
}

export function getCraft(params) {
    const path = validateStorePath(params.store_path)
    const craftId = requireString(params, 'craft_id')
    const access = requireStoreAccess(path, 'read')
    const craft = findCraft(String(access.store.getUniqueValue()), craftId)
    const iv = craft ? currentIndexVer(String(craft.getUniqueValue())) : null
    if (!craft || !iv) {
        return notFound('Craft not found', '/craft_id')
    }
    return { craft: craftRow(craft, iv) }
}

export function checkedAttachment(table, sysId, fileName, expectedSha, expectedSize, label) {
    const att = findAttachment(table, sysId, fileName)
    if (!att) {
        return stored('Attachment ' + label + ' is missing')
    }
    const attId = String(att.getUniqueValue())
    if (sha256OfAttachment(attId) !== expectedSha || attachmentSize(att) !== expectedSize) {
        return stored('Stored bytes of ' + label + ' do not match their digest')
    }
    return readBase64(att)
}

export function revisionFiles(params) {
    const path = validateStorePath(params.store_path)
    const craftId = requireString(params, 'craft_id')
    const digest = params.digest
    if (!isDigest(digest)) {
        return badParams('"digest" must be sha256:<64 hex>', '/digest')
    }
    let wanted = null
    if (params.paths !== undefined && params.paths !== null) {
        if (!Array.isArray(params.paths)) {
            return badParams('"paths" must be an array of strings', '/paths')
        }
        wanted = {}
        for (let i = 0; i < params.paths.length; i++) {
            if (typeof params.paths[i] !== 'string') {
                return badParams('"paths" must be an array of strings', '/paths')
            }
            wanted[params.paths[i]] = true
        }
    }
    // Optional response budget: assets that do not fit in the remaining budget (counted as
    // base64 characters, manifest and CRAFT.md included) are listed without content and must
    // be read with revisions/file_chunk.
    let budget = null
    if (params.max_inline_bytes !== undefined && params.max_inline_bytes !== null) {
        if (typeof params.max_inline_bytes !== 'number' || Math.floor(params.max_inline_bytes) !== params.max_inline_bytes || params.max_inline_bytes < 1) {
            return badParams('"max_inline_bytes" must be a positive integer', '/max_inline_bytes')
        }
        budget = params.max_inline_bytes
    }
    const access = requireStoreAccess(path, 'read')
    const craft = findCraft(String(access.store.getUniqueValue()), craftId)
    const rev = craft ? findRevision(String(craft.getUniqueValue()), digest) : null
    if (!craft || !rev || flag(rev, 'deleted')) {
        return notFound('Revision not found', '/digest')
    }
    const revId = String(rev.getUniqueValue())
    const files = []
    const found = {}

    // Manifest: its sha256 is the revision digest.
    const manifestB64 = checkedAttachment(
        T_REVISION,
        revId,
        MANIFEST_FILE,
        digest.substring(7),
        parseInt(String(rev.getValue('manifest_size')), 10),
        MANIFEST_FILE
    )
    let manifest
    try {
        manifest = JSON.parse(utf8Decode(b64Decode(manifestB64)))
    } catch (e) {
        return stored('Stored manifest is not valid JSON')
    }
    if (budget !== null) {
        budget -= b64Chars(parseInt(String(rev.getValue('manifest_size')), 10))
    }
    if (!wanted || wanted[MANIFEST_FILE]) {
        files.push({
            path: MANIFEST_FILE,
            b64: manifestB64,
            size: parseInt(String(rev.getValue('manifest_size')), 10),
            sha256: digest.substring(7),
            media_type: 'application/json',
            executable: false
        })
        found[MANIFEST_FILE] = true
    }
    if (!wanted || wanted[CRAFT_MD_FILE]) {
        const doc = manifest.craft_document || {}
        if (budget !== null) {
            budget -= b64Chars(doc.size)
        }
        files.push({
            path: CRAFT_MD_FILE,
            b64: checkedAttachment(T_REVISION, revId, CRAFT_MD_FILE, doc.sha256, doc.size, CRAFT_MD_FILE),
            size: doc.size,
            sha256: doc.sha256,
            media_type: 'text/markdown',
            executable: false
        })
        found[CRAFT_MD_FILE] = true
    }
    const assets = new GlideRecord(T_ASSET)
    assets.addQuery('revision', revId)
    assets.orderBy('path')
    assets.query()
    while (assets.next()) {
        const assetPath = String(assets.getValue('path'))
        if (wanted && !wanted[assetPath]) {
            continue
        }
        const sha = String(assets.getValue('sha256'))
        const size = parseInt(String(assets.getValue('size')), 10)
        if (budget !== null) {
            if (b64Chars(size) > budget) {
                files.push({
                    path: assetPath,
                    b64: null,
                    chunked: true,
                    size: size,
                    sha256: sha,
                    media_type: String(assets.getValue('media_type') || ''),
                    executable: flag(assets, 'executable')
                })
                found[assetPath] = true
                continue
            }
            budget -= b64Chars(size)
        }
        files.push({
            path: assetPath,
            b64: checkedAttachment(T_ASSET, String(assets.getUniqueValue()), assetFileName(String(assets.getUniqueValue()), sha), sha, size, assetPath),
            size: size,
            sha256: sha,
            media_type: String(assets.getValue('media_type') || ''),
            executable: flag(assets, 'executable')
        })
        found[assetPath] = true
    }
    if (wanted) {
        for (const p in wanted) {
            if (!found[p]) {
                return notFound('File not found in revision: ' + p, '/paths')
            }
        }
    }
    if (!wanted || wanted[CRAFT_MD_FILE]) {
        recordUsage(String(access.store.getUniqueValue()), String(craft.getUniqueValue()), digest)
    }
    return { files: files }
}

// Asset attachments are named '<sha256>' (no extension); revisions stored before the
// MIME-validation fix used '<sha256>.bin'.
function assetFileName(assetSysId, sha) {
    return findAttachment(T_ASSET, assetSysId, sha) ? sha : sha + '.bin'
}

function b64Chars(size) {
    return Math.ceil(size / 3) * 4
}

// POST /revisions/file_chunk: one aligned byte range of an asset, as base64.
// `offset` must be a multiple of 3 so the range maps onto whole base64 groups: the response is
// then an exact slice of the stored base64 and chunks concatenate into the base64 of the file.
// `length` is clamped to the server chunk size and, unless the range reaches the end of the
// file, rounded down to a multiple of 3. The caller advances by the decoded length of b64.
export function revisionFileChunk(params) {
    const path = validateStorePath(params.store_path)
    const craftId = requireString(params, 'craft_id')
    const filePath = requireString(params, 'path')
    if (!isDigest(params.digest)) {
        return badParams('"digest" must be sha256:<64 hex>', '/digest')
    }
    const offset = params.offset
    const length = params.length
    if (typeof offset !== 'number' || Math.floor(offset) !== offset || offset < 0 || offset % 3 !== 0) {
        return badParams('"offset" must be a non-negative integer multiple of 3', '/offset')
    }
    if (typeof length !== 'number' || Math.floor(length) !== length || length < 1) {
        return badParams('"length" must be a positive integer', '/length')
    }
    const access = requireStoreAccess(path, 'read')
    const craft = findCraft(String(access.store.getUniqueValue()), craftId)
    const rev = craft ? findRevision(String(craft.getUniqueValue()), params.digest) : null
    if (!craft || !rev || flag(rev, 'deleted')) {
        return notFound('Revision not found', '/digest')
    }
    const asset = new GlideRecord(T_ASSET)
    asset.addQuery('revision', String(rev.getUniqueValue()))
    asset.addQuery('path_hash', sha256Utf8(filePath))
    asset.setLimit(1)
    asset.query()
    if (!asset.next() || String(asset.getValue('path')) !== filePath) {
        return notFound('File not found in revision: ' + filePath, '/path')
    }
    const assetId = String(asset.getUniqueValue())
    const sha = String(asset.getValue('sha256'))
    const size = parseInt(String(asset.getValue('size')), 10)
    if (offset >= size) {
        return badParams('"offset" is beyond the end of the file', '/offset')
    }
    const att = findAttachment(T_ASSET, assetId, assetFileName(assetId, sha))
    if (!att) {
        return stored('Attachment ' + filePath + ' is missing')
    }
    if (sha256OfAttachment(String(att.getUniqueValue())) !== sha || attachmentSize(att) !== size) {
        return stored('Stored bytes of ' + filePath + ' do not match their digest')
    }
    let len = Math.min(length, limits().chunk_bytes, size - offset)
    const eof = offset + len >= size
    if (!eof) {
        len -= len % 3
    }
    const all = cleanB64(readBase64(att))
    const from = (offset / 3) * 4
    const b64 = eof ? all.substring(from) : all.substring(from, from + (len / 3) * 4)
    return { b64: b64, size: size, eof: eof }
}
