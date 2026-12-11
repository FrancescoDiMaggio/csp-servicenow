// Read-only view of one craft for the map page: every committed index version (oldest
// first), per-user usage of each revision, and the CRAFT.md text of one revision.
// Unlike revisions/files it never records usage, so opening a craft in the UI is not a "use".
import { GlideRecord } from '@servicenow/glide'
import { badParams, notFound, requireString } from './errors.js'
import { requireStoreAccess } from './access.js'
import { validateStorePath } from './stores.js'
import { T_USAGE } from './usage.js'
import {
    CRAFT_MD_FILE,
    MANIFEST_FILE,
    T_ASSET,
    T_INDEX_VER,
    T_REVISION,
    checkedAttachment,
    craftRow,
    currentIndexVer,
    findCraft,
    findRevision,
    flag
} from './crafts.js'
import { b64Decode, isDigest, utf8Decode } from './util.js'

const MAX_HISTORY = 500
const MAX_USAGE = 500

function parseIndex(text) {
    try {
        const v = JSON.parse(String(text || ''))
        return v && typeof v === 'object' ? v : {}
    } catch (e) {
        return {}
    }
}

function history(craftSysId) {
    const rows = []
    const gr = new GlideRecord(T_INDEX_VER)
    gr.addQuery('craft', craftSysId)
    gr.orderBy('seq')
    gr.setLimit(MAX_HISTORY)
    gr.query()
    while (gr.next()) {
        rows.push({
            seq: parseInt(String(gr.getValue('seq')), 10),
            updated_at: String(gr.getValue('updated_at') || ''),
            index_digest: String(gr.getValue('index_digest') || ''),
            committed_by: String(gr.getValue('sys_created_by') || ''),
            committed_on: String(gr.getValue('sys_created_on') || ''),
            index: parseIndex(gr.getValue('index_json'))
        })
    }
    return rows
}

function usage(craftSysId) {
    const rows = []
    const gr = new GlideRecord(T_USAGE)
    gr.addQuery('craft', craftSysId)
    gr.orderBy('first_used')
    gr.setLimit(MAX_USAGE)
    gr.query()
    while (gr.next()) {
        rows.push({
            user: String(gr.getElement('user.user_name') || ''),
            name: String(gr.getDisplayValue('user') || ''),
            digest: String(gr.getValue('digest') || ''),
            use_count: parseInt(String(gr.getValue('use_count')), 10) || 0,
            first_used: String(gr.getValue('first_used') || ''),
            last_used: String(gr.getValue('last_used') || '')
        })
    }
    return rows
}

function revisionContent(craftSysId, digest) {
    const rev = findRevision(craftSysId, digest)
    if (!rev || flag(rev, 'deleted')) {
        return null
    }
    const revId = String(rev.getUniqueValue())
    const manifestB64 = checkedAttachment(
        T_REVISION,
        revId,
        MANIFEST_FILE,
        digest.substring(7),
        parseInt(String(rev.getValue('manifest_size')), 10),
        MANIFEST_FILE
    )
    let manifest = {}
    try {
        manifest = JSON.parse(utf8Decode(b64Decode(manifestB64)))
    } catch (e) {
        manifest = {}
    }
    const doc = manifest.craft_document || {}
    const craftMd = utf8Decode(
        b64Decode(checkedAttachment(T_REVISION, revId, CRAFT_MD_FILE, doc.sha256, doc.size, CRAFT_MD_FILE))
    )
    const assets = []
    const agr = new GlideRecord(T_ASSET)
    agr.addQuery('revision', revId)
    agr.orderBy('path')
    agr.query()
    while (agr.next()) {
        assets.push({
            path: String(agr.getValue('path')),
            size: parseInt(String(agr.getValue('size')), 10),
            media_type: String(agr.getValue('media_type') || '')
        })
    }
    return {
        digest: digest,
        revoked: flag(rev, 'revoked'),
        craft_md: craftMd,
        craft_md_size: doc.size,
        assets: assets
    }
}

export function inspectCraft(params) {
    const path = validateStorePath(params.store_path)
    const craftId = requireString(params, 'craft_id')
    if (params.digest !== undefined && params.digest !== null && !isDigest(params.digest)) {
        return badParams('"digest" must be sha256:<64 hex>', '/digest')
    }
    const access = requireStoreAccess(path, 'read')
    const craft = findCraft(String(access.store.getUniqueValue()), craftId)
    const iv = craft ? currentIndexVer(String(craft.getUniqueValue())) : null
    if (!craft || !iv) {
        return notFound('Craft not found', '/craft_id')
    }
    const craftSysId = String(craft.getUniqueValue())
    const row = craftRow(craft, iv)
    const index = parseIndex(row.index_json)
    const digest = params.digest || index.default_revision_digest
    return {
        craft: row,
        history: history(craftSysId),
        usage: usage(craftSysId),
        revision: row.deleted || !digest ? null : revisionContent(craftSysId, digest)
    }
}
