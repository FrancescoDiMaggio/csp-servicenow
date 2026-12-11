// Pure JavaScript helpers (no Glide dependency): UTF-8, base64, SHA-256.
// SHA-256 over strings is done here so the digest is guaranteed to cover UTF-8 bytes,
// independently of how GlideDigest.getSHA256Hex encodes strings.

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

export function utf8Encode(str) {
    const out = []
    for (let i = 0; i < str.length; i++) {
        let c = str.charCodeAt(i)
        if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
            const d = str.charCodeAt(i + 1)
            if (d >= 0xdc00 && d <= 0xdfff) {
                c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00)
                i++
            }
        }
        if (c < 0x80) {
            out.push(c)
        } else if (c < 0x800) {
            out.push(0xc0 | (c >> 6), 0x80 | (c & 63))
        } else if (c < 0x10000) {
            out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63))
        } else {
            out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63))
        }
    }
    return out
}

export function utf8Decode(bytes) {
    let s = ''
    let i = 0
    while (i < bytes.length) {
        const b = bytes[i++]
        let c
        if (b < 0x80) {
            c = b
        } else if (b >= 0xc0 && b < 0xe0) {
            c = ((b & 31) << 6) | (bytes[i++] & 63)
        } else if (b >= 0xe0 && b < 0xf0) {
            c = ((b & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63)
        } else {
            c = ((b & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63)
        }
        if (c >= 0x10000) {
            c -= 0x10000
            s += String.fromCharCode(0xd800 + (c >> 10), 0xdc00 + (c & 1023))
        } else {
            s += String.fromCharCode(c)
        }
    }
    return s
}

export function isBase64(b64) {
    return typeof b64 === 'string' && b64.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(b64)
}

// Decoded byte length of a standard base64 string, without decoding it.
export function b64Size(b64) {
    let pad = 0
    if (b64.length > 0 && b64.charAt(b64.length - 1) === '=') pad++
    if (b64.length > 1 && b64.charAt(b64.length - 2) === '=') pad++
    return (b64.length / 4) * 3 - pad
}

export function b64Decode(b64) {
    const out = []
    for (let i = 0; i < b64.length; i += 4) {
        const a = B64.indexOf(b64.charAt(i))
        const b = B64.indexOf(b64.charAt(i + 1))
        const c = b64.charAt(i + 2) === '=' ? -1 : B64.indexOf(b64.charAt(i + 2))
        const d = b64.charAt(i + 3) === '=' ? -1 : B64.indexOf(b64.charAt(i + 3))
        out.push((a << 2) | (b >> 4))
        if (c >= 0) out.push(((b & 15) << 4) | (c >> 2))
        if (d >= 0) out.push(((c & 3) << 6) | d)
    }
    return out
}

const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98,
    0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8,
    0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819,
    0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
    0xc67178f2
]

function rotr(x, n) {
    return (x >>> n) | (x << (32 - n))
}

// SHA-256 of a byte array (array of 0..255), lowercase hex.
export function sha256Bytes(bytes) {
    const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]
    const len = bytes.length
    const padded = bytes.slice()
    padded.push(0x80)
    while (padded.length % 64 !== 56) padded.push(0)
    const bitHi = Math.floor((len * 8) / 4294967296)
    const bitLo = (len * 8) >>> 0
    padded.push((bitHi >>> 24) & 255, (bitHi >>> 16) & 255, (bitHi >>> 8) & 255, bitHi & 255)
    padded.push((bitLo >>> 24) & 255, (bitLo >>> 16) & 255, (bitLo >>> 8) & 255, bitLo & 255)
    const w = new Array(64)
    for (let off = 0; off < padded.length; off += 64) {
        for (let i = 0; i < 16; i++) {
            const j = off + i * 4
            w[i] = (padded[j] << 24) | (padded[j + 1] << 16) | (padded[j + 2] << 8) | padded[j + 3]
        }
        for (let i = 16; i < 64; i++) {
            const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)
            const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)
            w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0
        }
        let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7]
        for (let i = 0; i < 64; i++) {
            const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
            const ch = (e & f) ^ (~e & g)
            const t1 = (hh + S1 + ch + K[i] + w[i]) | 0
            const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
            const maj = (a & b) ^ (a & c) ^ (b & c)
            const t2 = (S0 + maj) | 0
            hh = g
            g = f
            f = e
            e = (d + t1) | 0
            d = c
            c = b
            b = a
            a = (t1 + t2) | 0
        }
        h[0] = (h[0] + a) | 0
        h[1] = (h[1] + b) | 0
        h[2] = (h[2] + c) | 0
        h[3] = (h[3] + d) | 0
        h[4] = (h[4] + e) | 0
        h[5] = (h[5] + f) | 0
        h[6] = (h[6] + g) | 0
        h[7] = (h[7] + hh) | 0
    }
    let hex = ''
    for (let i = 0; i < 8; i++) {
        hex += ('00000000' + (h[i] >>> 0).toString(16)).slice(-8)
    }
    return hex
}

// SHA-256 hex of the UTF-8 encoding of a string.
export function sha256Utf8(str) {
    return sha256Bytes(utf8Encode(str))
}

export function isDigest(v) {
    return typeof v === 'string' && /^sha256:[0-9a-f]{64}$/.test(v)
}

export function isHex256(v) {
    return typeof v === 'string' && /^[0-9a-f]{64}$/.test(v)
}

export function parseJson(str, what, onError) {
    try {
        return JSON.parse(str)
    } catch (e) {
        return onError(what + ' is not valid JSON')
    }
}

export function isPlainObject(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v)
}

// Raw bytes per upload chunk / ranged read for a given request limit. A multiple of 3, so the
// base64 of consecutive chunks concatenates into the base64 of the whole content (no padding
// except at the very end). base64 grows by 4/3, so 3/8 of the limit leaves ample room for the
// JSON envelope. Capped at 4 MiB to bound per-request memory.
export const MAX_CHUNK_BYTES = 4 * 1024 * 1024

export function chunkBytesFor(maxRequestBytes) {
    const raw = Math.min(Math.floor((maxRequestBytes * 3) / 8), MAX_CHUNK_BYTES)
    return Math.max(3, raw - (raw % 3))
}

// Strips line breaks that some base64 encoders insert.
export function cleanB64(s) {
    return s.indexOf('\n') >= 0 || s.indexOf('\r') >= 0 ? s.replace(/[\r\n]/g, '') : s
}
