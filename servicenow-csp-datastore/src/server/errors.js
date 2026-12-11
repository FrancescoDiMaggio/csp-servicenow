// Error model of the CSP REST contract: {"error": {code, reason, message, parameter?}}.

const HTTP_STATUS = {
    1001: 404,
    1002: 409,
    1003: 403,
    1006: 400,
    1007: 409,
    1008: 500,
    1009: 503,
    1010: 401,
    '-32602': 400,
    '-32603': 500
}

export class CspError extends Error {
    constructor(code, reason, message, parameter) {
        super(message)
        this.name = 'CspError'
        this.code = code
        this.reason = reason
        this.parameter = parameter
        this.status = HTTP_STATUS[String(code)] || 500
    }
}

export function fail(code, reason, message, parameter) {
    throw new CspError(code, reason, message, parameter)
}

export function notFound(message, parameter) {
    return fail(1001, 'not_found', message || 'Not found', parameter)
}

export function invalid(reason, message, parameter) {
    return fail(1006, reason || 'invalid_data', message, parameter)
}

export function badParams(message, parameter) {
    return fail(-32602, 'invalid_params', message, parameter)
}

export function sendError(response, err) {
    const body = {
        error: {
            code: err.code,
            reason: err.reason,
            message: err.message
        }
    }
    if (err.parameter) {
        body.error.parameter = err.parameter
    }
    writeJson(response, err.status, body)
}

// Writes the body with JSON.stringify ourselves: the platform serializer used by
// setBody prints large numbers in scientific notation (1.048576E7) and wraps the
// payload in {"result": ...}. Byte-exact strings and integers matter for CSP.
function writeJson(response, status, body) {
    response.setStatus(status)
    response.setContentType('application/json; charset=utf-8')
    response.getStreamWriter().writeString(JSON.stringify(body))
}

// Runs a route handler: parses the JSON body (unless `options.body === false`), writes
// the result, and maps every failure to the contract error body. Unknown exceptions
// become -32603 (internal).
export function run(handler, request, response, options) {
    const withBody = !options || options.body !== false
    try {
        let params = {}
        if (withBody) {
            params = parseBody(request)
        }
        const result = handler(params)
        writeJson(response, 200, result)
    } catch (e) {
        if (e instanceof CspError) {
            sendError(response, e)
        } else {
            sendError(response, new CspError(-32603, 'internal_error', 'Internal error: ' + describe(e)))
        }
    }
}

export function describe(e) {
    return e && e.message ? String(e.message) : String(e)
}

function parseBody(request) {
    const raw = request.body && request.body.dataString
    if (raw === undefined || raw === null || String(raw).length === 0) {
        return badParams('Missing JSON body')
    }
    let parsed
    try {
        parsed = JSON.parse(String(raw))
    } catch (e) {
        return badParams('Malformed JSON body')
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return badParams('Body must be a JSON object')
    }
    return parsed
}

export function requireString(params, name, options) {
    const v = params[name]
    if (typeof v !== 'string' || (!(options && options.allowEmpty) && v.length === 0)) {
        return badParams('"' + name + '" must be a non-empty string', '/' + name)
    }
    return v
}
