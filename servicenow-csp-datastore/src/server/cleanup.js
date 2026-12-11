// Hourly maintenance (scheduled script, see src/fluent/jobs.now.ts).
//
// 1. Upload sessions whose expires_at has passed, with their attachments (any state: open,
//    ready or consumed). Consumed uploads hold no bytes anymore, only the row.
// 2. Orphan crafts: a craft row that never got an index_ver (current_index_seq = 0 and no
//    index_ver row) and is older than one hour, with all its revisions, assets and
//    attachments. This is the leftover of a publish that lost the race or crashed before the
//    commit point (step 5/6 of the commit algorithm).
// Anything reachable from the max-seq index_ver of a craft is never touched: crafts that have
// an index_ver are skipped entirely, and the one-hour age keeps in-flight publishes safe.
import { gs, GlideDateTime, GlideRecord } from '@servicenow/glide'
import { describe } from './errors.js'
import { purgeRevision } from './commit.js'
import { T_CRAFT, T_REVISION, currentIndexVer } from './crafts.js'
import { deleteAttachmentsOf } from './digest.js'
import { T_UPLOAD } from './uploads.js'

const BATCH = 500
const ORPHAN_AGE_SECONDS = 3600

export function cleanupUploads() {
    const now = new GlideDateTime()
    const gr = new GlideRecord(T_UPLOAD)
    gr.addQuery('expires_at', '<', now.getValue())
    gr.setLimit(BATCH)
    gr.query()
    let n = 0
    while (gr.next()) {
        deleteAttachmentsOf(T_UPLOAD, String(gr.getUniqueValue()))
        gr.deleteRecord()
        n++
    }
    return n
}

export function cleanupOrphanCrafts() {
    const cutoff = new GlideDateTime()
    cutoff.addSeconds(-ORPHAN_AGE_SECONDS)
    const gr = new GlideRecord(T_CRAFT)
    gr.addEncodedQuery('current_index_seq=0^ORcurrent_index_seq=NULL')
    gr.addQuery('sys_created_on', '<', cutoff.getValue())
    gr.setLimit(BATCH)
    gr.query()
    let n = 0
    while (gr.next()) {
        const craftId = String(gr.getUniqueValue())
        if (currentIndexVer(craftId)) {
            continue // committed: the denormalized seq is only a stale cache
        }
        const revs = new GlideRecord(T_REVISION)
        revs.addQuery('craft', craftId)
        revs.query()
        while (revs.next()) {
            purgeRevision(revs)
        }
        gr.deleteRecord()
        n++
    }
    return n
}

export function cleanupJob() {
    let uploads = 0
    let crafts = 0
    try {
        uploads = cleanupUploads()
    } catch (e) {
        gs.error('[x_snc_csp_store] upload cleanup failed: ' + describe(e))
    }
    try {
        crafts = cleanupOrphanCrafts()
    } catch (e) {
        gs.error('[x_snc_csp_store] orphan craft cleanup failed: ' + describe(e))
    }
    gs.info('[x_snc_csp_store] cleanup removed ' + uploads + ' upload(s) and ' + crafts + ' orphan craft(s)')
}
