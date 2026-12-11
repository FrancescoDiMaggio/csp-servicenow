// Per-store access levels. Table ACLs are admin-only, so every table read goes through
// plain GlideRecord (no record ACL enforcement in scoped apps) and the rules below are
// the only authorization applied.
import { gs, GlideRecord } from '@servicenow/glide'
import { fail, notFound } from './errors.js'

export const T_STORE = 'x_snc_csp_store_store'
export const T_MEMBER = 'x_snc_csp_store_member'

export const ROLE_READER = 'x_snc_csp_store.reader'
export const ROLE_WRITER = 'x_snc_csp_store.writer'
export const ROLE_ADMIN = 'x_snc_csp_store.admin'

const RANK = { '': 0, read: 1, write: 2, admin: 3 }

export function rank(level) {
    return RANK[level] || 0
}

function maxLevel(a, b) {
    return rank(b) > rank(a) ? b : a
}

// Levels granted by member rows (direct or through group membership), keyed by store sys_id.
// With `storeId`, restricted to that store.
export function memberLevels(storeId) {
    const levels = {}
    const user = gs.getUser()
    const me = gs.getUserID()
    const gr = new GlideRecord(T_MEMBER)
    if (storeId) {
        gr.addQuery('store', storeId)
    }
    gr.addEncodedQuery('user=' + me + '^ORgroupISNOTEMPTY')
    gr.query()
    while (gr.next()) {
        const store = String(gr.getValue('store'))
        const userId = gr.getValue('user')
        const groupId = gr.getValue('group')
        const applies = (userId && String(userId) === String(me)) || (groupId && user.isMemberOf(String(groupId)))
        if (applies) {
            levels[store] = maxLevel(levels[store] || '', String(gr.getValue('level')))
        }
    }
    return levels
}

// Effective level ('' | read | write | admin) of the current user on a store record.
export function effectiveLevel(storeGr, memberMap) {
    let level = ''
    if (gs.hasRole(ROLE_ADMIN) || String(storeGr.getValue('owner')) === String(gs.getUserID())) {
        level = 'admin'
    }
    const levels = memberMap || memberLevels(String(storeGr.getUniqueValue()))
    level = maxLevel(level, levels[String(storeGr.getUniqueValue())] || '')
    if (String(storeGr.getValue('audience')) === 'organization' && gs.hasRole(ROLE_READER)) {
        level = maxLevel(level, 'read')
    }
    return level
}

export function findStore(path) {
    const gr = new GlideRecord(T_STORE)
    gr.addQuery('path', path)
    gr.setLimit(1)
    gr.query()
    return gr.next() ? gr : null
}

// Returns {store, level} or throws 404 (no level / missing) or 403 (visible but insufficient).
export function requireStoreAccess(path, needed) {
    const store = findStore(path)
    const level = store ? effectiveLevel(store) : ''
    if (!store || rank(level) === 0) {
        return notFound('Store not found', '/store_path')
    }
    if (rank(level) < rank(needed)) {
        return fail(1003, 'permission_denied', 'Insufficient access level on store (' + needed + ' required)', '/store_path')
    }
    return { store: store, level: level }
}
