// Usage log: counts reads of a revision's CRAFT.md per user. Logging never fails a read.
import { gs, GlideRecord, GlideDateTime } from '@servicenow/glide'
import { describe } from './errors.js'

export const T_USAGE = 'x_snc_csp_store_usage'

// Upserts the (user, craft, digest) row of the current user: use_count + 1, last_used = now.
export function recordUsage(storeId, craftSysId, digest) {
    try {
        const me = gs.getUserID()
        const now = new GlideDateTime()
        const gr = new GlideRecord(T_USAGE)
        gr.addQuery('user', me)
        gr.addQuery('craft', craftSysId)
        gr.addQuery('digest', digest)
        gr.setLimit(1)
        gr.query()
        if (gr.next()) {
            const count = parseInt(String(gr.getValue('use_count')), 10) || 0
            gr.setValue('use_count', count + 1)
            gr.setValue('last_used', now.getValue())
            gr.update()
        } else {
            gr.initialize()
            gr.setValue('user', me)
            gr.setValue('craft', craftSysId)
            gr.setValue('store', storeId)
            gr.setValue('digest', digest)
            gr.setValue('use_count', 1)
            gr.setValue('first_used', now.getValue())
            gr.setValue('last_used', now.getValue())
            gr.insert()
        }
    } catch (e) {
        gs.warn('[x_snc_csp_store] usage logging failed for ' + craftSysId + ': ' + describe(e))
    }
}
