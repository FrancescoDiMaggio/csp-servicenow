// Chunked asset uploads: POST /uploads/create, /uploads/append, /uploads/complete.
//
// An upload is a row of x_snc_csp_store_upload owned by its creator. Chunks are stored as
// attachments 'part-<index>' on that row. Every chunk but the last has exactly chunk_bytes
// bytes, and chunk_bytes is a multiple of 3, so the base64 of the chunks concatenated in order
// is the base64 of the whole content. /complete joins them that way, writes ONE attachment
// named by the sha256 (no extension, see digest.js) and verifies sha256 + size from the stored
// stream before deleting the parts. crafts/commit later copies that attachment onto the asset.
import { gs, GlideDateTime, GlideRecord, GlideSecureRandomUtil, GlideSysAttachment } from '@servicenow/glide'
import { badParams, fail, invalid, notFound, requireString } from './errors.js'
import { attachmentSize, deleteAttachmentsOf, findAttachment, readBase64, sha256OfAttachment, writeAttachment } from './digest.js'
import { limits } from './stores.js'
import { b64Size, cleanB64, isBase64, isHex256 } from './util.js'

export const T_UPLOAD = 'x_snc_csp_store_upload'
export const UPLOAD_TTL_SECONDS = 3600
export const MAX_UPLOAD_BYTES = 64 * 1024 * 1024
const OCTET = 'application/octet-stream'

function randomToken() {
    let token = ''
    try {
        // Static method on the platform class; absent on some releases, hence the fallback below.
        token = String(GlideSecureRandomUtil.getSecureRandomString(40))
    } catch (e) {
        token = ''
    }
    if (token.length < 32) {
        // Fallback: two random GUIDs (still 244 bits of the platform's UUID generator).
        token = String(gs.generateGUID()) + String(gs.generateGUID())
    }
    return 'up_' + token.substring(0, 40)
}

export function isExpired(gr) {
    const exp = String(gr.getValue('expires_at') || '')
    return !exp || new GlideDateTime(exp).getNumericValue() < new GlideDateTime().getNumericValue()
}

// The upload row of the current user. Unknown, expired or foreign uploads are all 404.
export function loadUpload(uploadId) {
    const gr = new GlideRecord(T_UPLOAD)
    gr.addQuery('session_id', uploadId)
    gr.setLimit(1)
    gr.query()
    if (!gr.next() || String(gr.getValue('owner')) !== String(gs.getUserID()) || isExpired(gr)) {
        return notFound('Upload not found or expired', '/upload_id')
    }
    return gr
}

function layout(gr) {
    const size = parseInt(String(gr.getValue('size')), 10)
    let chunk = 0
    try {
        chunk = parseInt(String(JSON.parse(String(gr.getValue('meta_json'))).chunk_bytes), 10)
    } catch (e) {
        chunk = 0
    }
    if (!(chunk > 0) || !(size > 0)) {
        return fail(1008, 'invalid_stored_data', 'Upload record is damaged')
    }
    const parts = Math.ceil(size / chunk)
    return { size: size, chunk: chunk, parts: parts, lastSize: size - (parts - 1) * chunk }
}

function partSize(l, index) {
    return index < l.parts - 1 ? l.chunk : l.lastSize
}

function requireIndex(params) {
    const v = params.index
    if (typeof v !== 'number' || Math.floor(v) !== v || v < 0) {
        return badParams('"index" must be a non-negative integer', '/index')
    }
    return v
}

export function createUpload(params) {
    if (!isHex256(params.sha256)) {
        return badParams('"sha256" must be 64 lowercase hex characters', '/sha256')
    }
    const size = params.size
    if (typeof size !== 'number' || Math.floor(size) !== size || size < 1) {
        return badParams('"size" must be a positive integer', '/size')
    }
    if (size > MAX_UPLOAD_BYTES) {
        return invalid('too_large', 'size exceeds the maximum upload size of ' + MAX_UPLOAD_BYTES + ' bytes', '/size')
    }
    const chunk = limits().chunk_bytes
    const expires = new GlideDateTime()
    expires.addSeconds(UPLOAD_TTL_SECONDS)
    const gr = new GlideRecord(T_UPLOAD)
    gr.initialize()
    const id = randomToken()
    gr.setValue('session_id', id)
    gr.setValue('owner', String(gs.getUserID()))
    gr.setValue('expires_at', expires.getValue())
    gr.setValue('state', 'open')
    gr.setValue('sha256', params.sha256)
    gr.setValue('size', size)
    gr.setValue('meta_json', JSON.stringify({ chunk_bytes: chunk }))
    if (!gr.insert()) {
        return fail(1009, 'unavailable', 'Could not create the upload')
    }
    return { upload_id: id, chunk_bytes: chunk, expires_at: expires.getValue().replace(' ', 'T') + 'Z' }
}

export function appendChunk(params) {
    const id = requireString(params, 'upload_id')
    const gr = loadUpload(id)
    const index = requireIndex(params)
    const b64 = requireString(params, 'b64')
    if (String(gr.getValue('state')) !== 'open') {
        return invalid('upload_not_open', 'Upload is not open for new chunks', '/upload_id')
    }
    if (!isBase64(b64)) {
        return invalid('invalid_data', 'b64 must be base64', '/b64')
    }
    const l = layout(gr)
    if (index >= l.parts) {
        return invalid('invalid_data', 'index out of range (' + l.parts + ' chunks expected)', '/index')
    }
    const expected = partSize(l, index)
    if (b64Size(b64) !== expected) {
        return invalid('file_mismatch', 'chunk ' + index + ' must have exactly ' + expected + ' bytes', '/b64')
    }
    const name = 'part-' + index
    const sa = new GlideSysAttachment()
    // Idempotent per index: replace any earlier copy of the same chunk.
    let old = findAttachment(T_UPLOAD, String(gr.getUniqueValue()), name)
    while (old) {
        sa.deleteAttachment(String(old.getUniqueValue()))
        old = findAttachment(T_UPLOAD, String(gr.getUniqueValue()), name)
    }
    if (!writeAttachment(gr, name, OCTET, b64)) {
        return fail(1009, 'unavailable', 'Could not store chunk ' + index)
    }
    const stored = findAttachment(T_UPLOAD, String(gr.getUniqueValue()), name)
    if (!stored || attachmentSize(stored) !== expected) {
        return fail(1009, 'unavailable', 'Stored chunk ' + index + ' has an unexpected size')
    }
    return { upload_id: id, index: index, size: expected }
}

function completeView(gr) {
    return {
        upload_id: String(gr.getValue('session_id')),
        state: String(gr.getValue('state')),
        sha256: String(gr.getValue('sha256')),
        size: parseInt(String(gr.getValue('size')), 10)
    }
}

export function completeUpload(params) {
    const id = requireString(params, 'upload_id')
    const gr = loadUpload(id)
    const state = String(gr.getValue('state'))
    const sysId = String(gr.getUniqueValue())
    const sha = String(gr.getValue('sha256'))
    const l = layout(gr)
    if (state === 'consumed') {
        return invalid('upload_consumed', 'Upload was already used by a commit', '/upload_id')
    }
    if (state === 'ready') {
        if (findAttachment(T_UPLOAD, sysId, sha)) {
            return completeView(gr)
        }
        return fail(1008, 'invalid_stored_data', 'Ready upload lost its content')
    }
    const sa = new GlideSysAttachment()
    let joined = ''
    const pieces = []
    for (let i = 0; i < l.parts; i++) {
        const att = findAttachment(T_UPLOAD, sysId, 'part-' + i)
        if (!att) {
            return invalid('upload_incomplete', 'Chunk ' + i + ' has not been uploaded', '/upload_id')
        }
        if (attachmentSize(att) !== partSize(l, i)) {
            return invalid('file_mismatch', 'Stored chunk ' + i + ' has an unexpected size', '/upload_id')
        }
        const piece = cleanB64(readBase64(att))
        if (b64Size(piece) !== partSize(l, i)) {
            return fail(1008, 'invalid_stored_data', 'Stored chunk ' + i + ' is damaged')
        }
        pieces.push(piece)
    }
    joined = pieces.join('')
    // A previous failed attempt may have left a final attachment behind.
    let stale = findAttachment(T_UPLOAD, sysId, sha)
    while (stale) {
        sa.deleteAttachment(String(stale.getUniqueValue()))
        stale = findAttachment(T_UPLOAD, sysId, sha)
    }
    // No file extension: see the MIME validation note in commit.js.
    const attId = writeAttachment(gr, sha, OCTET, joined)
    joined = ''
    if (!attId) {
        return fail(1009, 'unavailable', 'Could not store the assembled upload')
    }
    const final = findAttachment(T_UPLOAD, sysId, sha)
    if (!final || attachmentSize(final) !== l.size || sha256OfAttachment(attId) !== sha) {
        sa.deleteAttachment(attId)
        return fail(1006, 'file_mismatch', 'Assembled upload does not match the declared sha256/size', '/upload_id')
    }
    for (let i = 0; i < l.parts; i++) {
        let p = findAttachment(T_UPLOAD, sysId, 'part-' + i)
        while (p) {
            sa.deleteAttachment(String(p.getUniqueValue()))
            p = findAttachment(T_UPLOAD, sysId, 'part-' + i)
        }
    }
    gr.setValue('state', 'ready')
    gr.update()
    return completeView(gr)
}

// Used by crafts/commit (step 2): the upload must be the caller's, ready, and match the
// declared asset. Returns the upload row sys_id.
export function checkUploadForAsset(asset, where) {
    if (typeof asset.upload_id !== 'string' || asset.upload_id.length === 0) {
        return invalid('invalid_data', 'upload_id must be a non-empty string', where)
    }
    const gr = loadUpload(asset.upload_id)
    if (String(gr.getValue('state')) !== 'ready') {
        return invalid('upload_not_ready', 'Upload is not complete', where)
    }
    if (String(gr.getValue('sha256')) !== asset.sha256 || parseInt(String(gr.getValue('size')), 10) !== asset.size) {
        return fail(1006, 'file_mismatch', 'Upload does not match the asset sha256/size: ' + asset.path, where)
    }
    if (!findAttachment(T_UPLOAD, String(gr.getUniqueValue()), asset.sha256)) {
        return fail(1008, 'invalid_stored_data', 'Ready upload lost its content')
    }
    return String(gr.getUniqueValue())
}

// After the commit point: the upload is spent. Its bytes now live on the asset record.
export function consumeUpload(uploadSysId) {
    const gr = new GlideRecord(T_UPLOAD)
    if (gr.get(uploadSysId)) {
        deleteAttachmentsOf(T_UPLOAD, uploadSysId)
        gr.setValue('state', 'consumed')
        gr.update()
    }
}
