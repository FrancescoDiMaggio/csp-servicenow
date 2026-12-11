// whoami, limits and store endpoints.
import { gs, GlideRecord } from '@servicenow/glide'
import { badParams, fail, invalid, requireString } from './errors.js'
import {
    ROLE_ADMIN,
    ROLE_READER,
    ROLE_WRITER,
    T_STORE,
    effectiveLevel,
    findStore,
    memberLevels,
    rank,
    requireStoreAccess
} from './access.js'
import { chunkBytesFor, isDigest, isPlainObject } from './util.js'

const AUDIENCES = ['personal', 'shared', 'organization']
const DEFAULT_MAX_REQUEST_BYTES = 10485760

export function browserUrl(table, sysId) {
    return String(gs.getProperty('glide.servlet.uri') || '') + table + '.do?sys_id=' + sysId
}

export function whoami() {
    const roles = []
    const names = [ROLE_ADMIN, ROLE_WRITER, ROLE_READER]
    for (let i = 0; i < names.length; i++) {
        if (gs.hasRole(names[i])) {
            roles.push(names[i])
        }
    }
    return { user_name: String(gs.getUserName()), user_sys_id: String(gs.getUserID()), roles: roles }
}

export function limits() {
    const raw = parseInt(String(gs.getProperty('x_snc_csp_store.max_request_bytes', String(DEFAULT_MAX_REQUEST_BYTES))), 10)
    const max = raw > 0 ? raw : DEFAULT_MAX_REQUEST_BYTES
    return { max_request_bytes: max, chunk_bytes: chunkBytesFor(max) }
}

export function storeView(gr, level) {
    return {
        store: {
            path: String(gr.getValue('path')),
            metadata_json: String(gr.getValue('metadata_json') || ''),
            metadata_digest: String(gr.getValue('metadata_digest') || ''),
            audience: String(gr.getValue('audience') || ''),
            level: level,
            browser_url: browserUrl(T_STORE, String(gr.getUniqueValue()))
        }
    }
}

export function validateStorePath(path) {
    if (
        typeof path !== 'string' ||
        path.length === 0 ||
        path.length > 255 ||
        path.charAt(0) === '/' ||
        path.charAt(path.length - 1) === '/'
    ) {
        return badParams('"store_path" must be a non-empty path without leading or trailing slash', '/store_path')
    }
    return path
}

// Parses and checks csp_store.json; returns the parsed object.
function checkMetadata(params, path) {
    const json = requireString(params, 'metadata_json')
    if (!isDigest(params.metadata_digest)) {
        return badParams('"metadata_digest" must be sha256:<64 hex>', '/metadata_digest')
    }
    let doc
    try {
        doc = JSON.parse(json)
    } catch (e) {
        return invalid('invalid_data', 'metadata_json is not valid JSON', '/metadata_json')
    }
    if (!isPlainObject(doc)) {
        return invalid('invalid_data', 'metadata_json must be a JSON object', '/metadata_json')
    }
    const uri = doc.uri
    const suffix = '/' + path
    if (typeof uri !== 'string' || uri.length < suffix.length || uri.substring(uri.length - suffix.length) !== suffix) {
        return invalid('invalid_data', 'metadata uri must end with /' + path, '/metadata_json')
    }
    return doc
}

function applyMetadata(gr, doc, json, digest) {
    gr.setValue('name', typeof doc.name === 'string' ? doc.name : '')
    gr.setValue('description', typeof doc.description === 'string' ? doc.description : '')
    gr.setValue('guidelines', typeof doc.guidelines === 'string' ? doc.guidelines : '')
    gr.setValue('tags', JSON.stringify(Array.isArray(doc.tags) ? doc.tags : []))
    gr.setValue('curator_json', isPlainObject(doc.curator) ? JSON.stringify(doc.curator) : '')
    gr.setValue('metadata_json', json)
    gr.setValue('metadata_digest', digest)
    gr.setValue('updated_at', new Date().toISOString())
}

export function getStore(params) {
    const path = validateStorePath(params.store_path)
    const access = requireStoreAccess(path, 'read')
    return storeView(access.store, access.level)
}

export function createStore(params) {
    const path = validateStorePath(params.store_path)
    const audience = params.audience
    if (audience === 'public') {
        return invalid('audience_unsupported', 'Audience "public" is not supported', '/audience')
    }
    if (AUDIENCES.indexOf(audience) < 0) {
        return invalid('invalid_data', 'audience must be personal, shared or organization', '/audience')
    }
    if (!gs.hasRole(ROLE_WRITER)) {
        return fail(1003, 'permission_denied', 'Role ' + ROLE_WRITER + ' is required to create stores')
    }
    const doc = checkMetadata(params, path)
    if (findStore(path)) {
        return fail(1002, 'already_exists', 'Store already exists', '/store_path')
    }
    const gr = new GlideRecord(T_STORE)
    gr.initialize()
    gr.setValue('path', path)
    gr.setValue('audience', audience)
    gr.setValue('owner', gs.getUserID())
    applyMetadata(gr, doc, params.metadata_json, params.metadata_digest)
    let id = null
    try {
        id = gr.insert()
    } catch (e) {
        id = null
    }
    if (!id) {
        // Lost a race on the unique path index, or a transient failure.
        if (findStore(path)) {
            return fail(1002, 'already_exists', 'Store already exists', '/store_path')
        }
        return fail(1009, 'unavailable', 'Could not create the store')
    }
    const created = findStore(path)
    return storeView(created, effectiveLevel(created))
}

export function updateStore(params) {
    const path = validateStorePath(params.store_path)
    const access = requireStoreAccess(path, 'admin')
    const doc = checkMetadata(params, path)
    if (!isDigest(params.expected_metadata_digest)) {
        return badParams('"expected_metadata_digest" must be sha256:<64 hex>', '/expected_metadata_digest')
    }
    const store = access.store
    if (String(store.getValue('metadata_digest')) !== params.expected_metadata_digest) {
        return fail(1007, 'precondition_failed', 'Store metadata changed concurrently', '/expected_metadata_digest')
    }
    // Conditional update: the digest filter makes the CAS safe against concurrent writers.
    const upd = new GlideRecord(T_STORE)
    upd.addQuery('sys_id', store.getUniqueValue())
    upd.addQuery('metadata_digest', params.expected_metadata_digest)
    upd.setLimit(1)
    upd.query()
    if (!upd.next()) {
        return fail(1007, 'precondition_failed', 'Store metadata changed concurrently', '/expected_metadata_digest')
    }
    applyMetadata(upd, doc, params.metadata_json, params.metadata_digest)
    if (!upd.update()) {
        return fail(1009, 'unavailable', 'Could not update the store')
    }
    const fresh = findStore(path)
    return storeView(fresh, access.level)
}

export function searchStores(params) {
    const text = typeof params.text === 'string' ? params.text.toLowerCase() : ''
    let limit = typeof params.limit === 'number' ? Math.floor(params.limit) : 100
    if (!(limit > 0)) {
        limit = 100
    }
    if (limit > 1000) {
        limit = 1000
    }
    const levels = memberLevels()
    const stores = []
    const gr = new GlideRecord(T_STORE)
    gr.orderBy('path')
    gr.query()
    while (gr.next() && stores.length < limit) {
        if (rank(effectiveLevel(gr, levels)) < 1) {
            continue
        }
        const path = String(gr.getValue('path'))
        const name = String(gr.getValue('name') || '')
        const description = String(gr.getValue('description') || '')
        const tagsRaw = String(gr.getValue('tags') || '[]')
        let tags = []
        try {
            const parsed = JSON.parse(tagsRaw)
            tags = Array.isArray(parsed) ? parsed : []
        } catch (e) {
            tags = []
        }
        if (text) {
            const hay = [path, name, description].concat(tags.map(String)).join('\n').toLowerCase()
            if (hay.indexOf(text) < 0) {
                continue
            }
        }
        stores.push({
            path: path,
            name: name,
            description: description,
            tags: tags,
            browser_url: browserUrl(T_STORE, String(gr.getUniqueValue()))
        })
    }
    return { stores: stores }
}
