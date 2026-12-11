// Attachment storage and hashing. Raw bytes live only in sys_attachment.
import { GlideDigest, GlideSysAttachment } from '@servicenow/glide'

// Lookup of a named attachment on a record. Returns the sys_attachment GlideRecord or null.
export function findAttachment(table, sysId, fileName) {
    const gr = new GlideSysAttachment().getAttachments(table, sysId)
    while (gr.next()) {
        if (String(gr.getValue('file_name')) === fileName) {
            return gr
        }
    }
    return null
}

// Stores base64 bytes as an attachment. Returns the attachment sys_id (empty string on failure).
export function writeAttachment(recordGr, fileName, contentType, b64) {
    const id = new GlideSysAttachment().writeBase64(recordGr, fileName, contentType, b64)
    return id ? String(id) : ''
}

// SHA-256 hex of the stored bytes, computed from the attachment stream.
export function sha256OfAttachment(attSysId) {
    const stream = new GlideSysAttachment().getContentStream(attSysId)
    return String(new GlideDigest().getSHA256HexFromInputStream(stream)).toLowerCase()
}

export function attachmentSize(attGr) {
    return parseInt(String(attGr.getValue('size_bytes')), 10)
}

export function readBase64(attGr) {
    return String(new GlideSysAttachment().getContentBase64(attGr))
}

export function deleteAttachmentsOf(table, sysId) {
    const sa = new GlideSysAttachment()
    const ids = []
    const gr = sa.getAttachments(table, sysId)
    while (gr.next()) {
        ids.push(String(gr.getUniqueValue()))
    }
    for (let i = 0; i < ids.length; i++) {
        sa.deleteAttachment(ids[i])
    }
}
