'use strict';

var parseDSN = require('./dsn').parseDSN;

var MAX_BODY_LENGTH = 100000;

/**
 * Reads the DSN from the first line of an envelope.
 *
 * @param {string} body - The envelope body
 * @return {string|null} - The DSN, or null when the envelope is not readable
 */
function readHeaderDsn(body) {
    var newline;
    var header;

    if (!body || typeof body !== 'string') {
        return null;
    }

    newline = body.indexOf('\n');

    if (newline < 1) {
        return null;
    }

    try {
        header = JSON.parse(body.substring(0, newline));
    } catch (e) {
        return null;
    }

    return header && header.dsn ? String(header.dsn) : null;
}

/**
 * Whether two DSNs point at the same project and public key.
 *
 * @param {string} left - The first DSN
 * @param {string} right - The second DSN
 * @return {boolean} - Whether they match
 */
function sameProject(left, right) {
    var first = parseDSN(left);
    var second = parseDSN(right);

    if (!first || !second) {
        return false;
    }

    return first.publicKey === second.publicKey
        && first.host === second.host
        && String(first.port || '') === String(second.port || '')
        && String(first.projectId) === String(second.projectId);
}

/**
 * Decides whether a browser envelope may be forwarded.
 * The body is posted to the site DSN only, and only when its own DSN matches.
 * That keeps the storefront from becoming an open proxy.
 *
 * @param {string} body - The envelope body
 * @param {string} configuredDsn - The site DSN
 * @return {{ok: boolean, status: number}} - The decision
 */
function acceptTunnel(body, configuredDsn) {
    if (!body || !configuredDsn) {
        return { ok: false, status: 400 };
    }

    if (body.length > MAX_BODY_LENGTH) {
        return { ok: false, status: 413 };
    }

    if (!sameProject(readHeaderDsn(body), configuredDsn)) {
        return { ok: false, status: 400 };
    }

    return { ok: true, status: 200 };
}

module.exports = {
    readHeaderDsn: readHeaderDsn,
    sameProject: sameProject,
    acceptTunnel: acceptTunnel,
    MAX_BODY_LENGTH: MAX_BODY_LENGTH
};
