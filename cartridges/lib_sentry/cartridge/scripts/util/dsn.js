'use strict';

/**
 * DSN shape: {protocol}://{publicKey}[:{secret}]@{host}[:{port}][/{path}]/{projectId}
 * The public key and host cannot contain "@" or "/". Project ids are numeric.
 * @type {RegExp}
 */
var DSN_PATTERN = /^(https?):\/\/([^@/:]+)(?::([^@/]+))?@([^/:?#]+)(?::(\d+))?(\/.*)?$/;

/**
 * Parses a Sentry DSN into the pieces needed to call the envelope endpoint.
 * Accepts SaaS hosts (including regional ingest hosts) and self-hosted hosts.
 *
 * @param {string} dsn - The DSN
 * @return {Object|null} - The parsed DSN, or null when it is not a DSN
 */
function parseDSN(dsn) {
    if (!dsn || typeof dsn !== 'string') {
        return null;
    }

    var match = dsn.replace(/^\s+|\s+$/g, '').match(DSN_PATTERN);

    if (!match) {
        return null;
    }

    var path = match[6] || '';
    var segments = path.split('/');
    var projectId = segments.length ? segments[segments.length - 1] : '';

    if (!projectId || !/^\d+$/.test(projectId)) {
        return null;
    }

    var prefix = [];
    var index;

    for (index = 0; index < segments.length - 1; index += 1) {
        if (segments[index]) {
            prefix.push(segments[index]);
        }
    }

    return {
        protocol: match[1],
        publicKey: match[2],
        secretKey: match[3] || null,
        host: match[4],
        port: match[5] || null,
        path: prefix.length ? '/' + prefix.join('/') : '',
        projectId: projectId
    };
}

/**
 * Builds the envelope ingestion URL. The public key is not placed in the URL.
 *
 * @param {Object} parsed - A DSN parsed by parseDSN
 * @return {string} - The envelope endpoint
 */
function getEnvelopeEndpoint(parsed) {
    var port = parsed.port ? ':' + parsed.port : '';

    return parsed.protocol + '://' + parsed.host + port + parsed.path
        + '/api/' + parsed.projectId + '/envelope/';
}

/**
 * Builds the X-Sentry-Auth header for protocol version 7.
 * sentry_timestamp is not sent; the envelope sent_at header replaces it.
 *
 * @param {Object} parsed - A DSN parsed by parseDSN
 * @param {string} clientName - SDK name
 * @param {string} clientVersion - SDK version
 * @return {string} - The header value
 */
function getAuthHeader(parsed, clientName, clientVersion) {
    var header = 'Sentry sentry_version=7'
        + ', sentry_client=' + clientName + '/' + clientVersion
        + ', sentry_key=' + parsed.publicKey;

    if (parsed.secretKey) {
        header += ', sentry_secret=' + parsed.secretKey;
    }

    return header;
}

module.exports = {
    parseDSN: parseDSN,
    getEnvelopeEndpoint: getEnvelopeEndpoint,
    getAuthHeader: getAuthHeader
};
