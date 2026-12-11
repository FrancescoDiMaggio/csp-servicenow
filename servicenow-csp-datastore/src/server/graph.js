// Graph data for the /map page: stores readable by the current user, their live crafts,
// the people around them (publishers, provenance authors, users) and the relations.
// Only stores with an effective level >= read are included (same rules as access.js).
import { gs, GlideRecord } from '@servicenow/glide'
import { T_STORE, effectiveLevel, memberLevels, rank } from './access.js'
import { T_CRAFT, currentIndexVer, craftRow } from './crafts.js'
import { T_USAGE } from './usage.js'
import { describe } from './errors.js'

const MAX_CRAFTS = 2000
const MAX_USAGE = 20000
const MEMORY_KINDS = { insight: true, note: true, failure: true }
const URI_PREFIX = 'csp+https://'

function parseJson(text) {
    try {
        const v = JSON.parse(String(text || ''))
        return v && typeof v === 'object' ? v : {}
    } catch (e) {
        return {}
    }
}

// "<host>/<user_name>" -> "<user_name>"
function userNameOf(by) {
    if (typeof by !== 'string' || by.length === 0) {
        return ''
    }
    const i = by.lastIndexOf('/')
    return i >= 0 ? by.substring(i + 1) : by
}

// CraftUri -> "<store_path>#<craft_id>" key, or ''.
function craftKeyOf(uri) {
    if (typeof uri !== 'string' || uri.indexOf(URI_PREFIX) !== 0) {
        return ''
    }
    const rest = uri.substring(URI_PREFIX.length)
    const slash = rest.indexOf('/')
    const hash = rest.indexOf('#')
    if (slash < 0 || hash < slash) {
        return ''
    }
    let id = rest.substring(hash + 1)
    const at = id.indexOf('@')
    if (at >= 0) {
        id = id.substring(0, at)
    }
    return rest.substring(slash + 1, hash) + '#' + id
}

function replacedByOf(section) {
    const list = section && Array.isArray(section.replaced_by) ? section.replaced_by : []
    return list.filter(function (u) {
        return typeof u === 'string'
    })
}

export function buildGraph() {
    const memberMap = memberLevels()
    const stores = []
    const storeById = {}
    const sgr = new GlideRecord(T_STORE)
    sgr.orderBy('path')
    sgr.query()
    while (sgr.next()) {
        const level = effectiveLevel(sgr, memberMap)
        if (rank(level) < 1) {
            continue
        }
        const id = String(sgr.getUniqueValue())
        const entry = {
            path: String(sgr.getValue('path')),
            name: String(sgr.getValue('name') || ''),
            level: level
        }
        stores.push(entry)
        storeById[id] = entry
    }

    const crafts = []
    const craftBySysId = {}
    const keys = {}
    const usernames = {}
    const published = []
    const publishedSeen = {}
    let truncated = false

    const storeIds = Object.keys(storeById)
    if (storeIds.length > 0) {
        const cgr = new GlideRecord(T_CRAFT)
        cgr.addQuery('store', 'IN', storeIds.join(','))
        cgr.addQuery('deleted', false)
        cgr.addQuery('current_index_seq', '>', 0)
        cgr.orderBy('sort_key')
        cgr.setLimit(MAX_CRAFTS + 1)
        cgr.query()
        while (cgr.next()) {
            if (crafts.length >= MAX_CRAFTS) {
                truncated = true
                break
            }
            try {
                const iv = currentIndexVer(String(cgr.getUniqueValue()))
                if (!iv) {
                    continue
                }
                const row = craftRow(cgr, iv)
                if (row.deleted || !row.default_revision) {
                    continue
                }
                const store = storeById[String(cgr.getValue('store'))]
                const index = parseJson(row.index_json)
                const fm = parseJson(row.default_revision.frontmatter_json)
                const kinds = Array.isArray(fm.kinds)
                    ? fm.kinds.filter(function (k) {
                          return typeof k === 'string'
                      })
                    : []
                let memory = false
                for (let i = 0; i < kinds.length; i++) {
                    if (MEMORY_KINDS[kinds[i]]) {
                        memory = true
                    }
                }
                let status = ''
                let replacedBy = []
                if (index.revoked || row.default_revision.revoked) {
                    status = 'revoked'
                    replacedBy = replacedByOf(index.revoked)
                } else if (index.deprecated) {
                    status = 'deprecated'
                    replacedBy = replacedByOf(index.deprecated)
                }
                const entry = (index.revisions && index.revisions[row.default_revision.digest]) || {}
                const key = store.path + '#' + row.craft_id
                const publishers = {}
                const mark = function (by) {
                    const un = userNameOf(by)
                    if (un) {
                        publishers[un] = true
                        usernames[un] = true
                    }
                }
                const revs = index.revisions || {}
                for (const d in revs) {
                    if (revs[d] && !revs[d].deleted) {
                        mark(revs[d].by)
                    }
                }
                const prov = Array.isArray(fm.provenance) ? fm.provenance : []
                for (let i = 0; i < prov.length; i++) {
                    if (prov[i]) {
                        mark(prov[i].by)
                    }
                }
                for (const un in publishers) {
                    if (!publishedSeen[un + '|' + key]) {
                        publishedSeen[un + '|' + key] = true
                        published.push({ person: un, craft: key })
                    }
                }
                keys[key] = true
                craftBySysId[String(cgr.getUniqueValue())] = key
                crafts.push({
                    key: key,
                    store: store.path,
                    craft_id: row.craft_id,
                    name: String(fm.name || cgr.getValue('name') || row.craft_id),
                    description: String(fm.description || ''),
                    kinds: kinds,
                    type: memory ? 'memory' : 'craft',
                    status: status,
                    updated_at: row.updated_at,
                    source: typeof entry.source === 'string' ? entry.source : '',
                    replaced_by: replacedBy,
                    browser_url: row.browser_url
                })
            } catch (e) {
                gs.warn('[x_snc_csp_store] graph skipped craft ' + cgr.getValue('craft_id') + ': ' + describe(e))
            }
        }
    }

    // Relations between visible crafts only.
    const derived = []
    const replaced = []
    for (let i = 0; i < crafts.length; i++) {
        const c = crafts[i]
        const from = craftKeyOf(c.source)
        if (from && keys[from] && from !== c.key) {
            derived.push({ from: c.key, to: from })
        }
        for (let j = 0; j < c.replaced_by.length; j++) {
            const to = craftKeyOf(c.replaced_by[j])
            if (to && keys[to] && to !== c.key) {
                replaced.push({ from: c.key, to: to })
            }
        }
    }

    // Usage, summed over digests per (user, craft).
    const usageBy = {}
    const sysIds = Object.keys(craftBySysId)
    if (sysIds.length > 0) {
        const ugr = new GlideRecord(T_USAGE)
        ugr.addQuery('craft', 'IN', sysIds.join(','))
        ugr.setLimit(MAX_USAGE)
        ugr.query()
        const userSysIds = {}
        while (ugr.next()) {
            const uid = String(ugr.getValue('user'))
            const key = craftBySysId[String(ugr.getValue('craft'))]
            const k = uid + '|' + key
            const last = String(ugr.getValue('last_used') || '')
            const count = parseInt(String(ugr.getValue('use_count')), 10) || 0
            if (!usageBy[k]) {
                usageBy[k] = { user_sys_id: uid, craft: key, count: 0, last_used: '' }
            }
            usageBy[k].count += count
            if (last > usageBy[k].last_used) {
                usageBy[k].last_used = last
            }
            userSysIds[uid] = true
        }
        // user sys_id -> user_name
        const ids = Object.keys(userSysIds)
        const nameById = {}
        if (ids.length > 0) {
            const ur = new GlideRecord('sys_user')
            ur.addQuery('sys_id', 'IN', ids.join(','))
            ur.query()
            while (ur.next()) {
                nameById[String(ur.getUniqueValue())] = String(ur.getValue('user_name'))
            }
        }
        for (const k in usageBy) {
            usageBy[k].person = nameById[usageBy[k].user_sys_id] || ''
            if (usageBy[k].person) {
                usernames[usageBy[k].person] = true
            }
        }
    }
    const used = []
    for (const k in usageBy) {
        if (usageBy[k].person) {
            used.push({
                person: usageBy[k].person,
                craft: usageBy[k].craft,
                count: usageBy[k].count,
                last_used: usageBy[k].last_used
            })
        }
    }

    // People: display names for every user_name seen.
    const people = []
    const names = Object.keys(usernames)
    const found = {}
    if (names.length > 0) {
        const ur = new GlideRecord('sys_user')
        ur.addQuery('user_name', 'IN', names.join(','))
        ur.query()
        while (ur.next()) {
            const un = String(ur.getValue('user_name'))
            found[un] = true
            people.push({ id: un, name: String(ur.getValue('name') || un) })
        }
    }
    for (let i = 0; i < names.length; i++) {
        if (!found[names[i]]) {
            people.push({ id: names[i], name: names[i] })
        }
    }

    return {
        stores: stores,
        people: people,
        crafts: crafts,
        published: published,
        used: used,
        derived: derived,
        replaced: replaced,
        truncated: truncated
    }
}
