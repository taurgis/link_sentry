'use strict';

var forEach = require('*/cartridge/scripts/util/collections').forEach;
var isSensitiveHeader = require('*/cartridge/scripts/util/scrub').isSensitiveHeader;
var scrubQueryString = require('*/cartridge/scripts/util/scrub').scrubQueryString;
var scrubUrl = require('*/cartridge/scripts/util/scrub').scrubUrl;

/**
 * Gets the headers from the HTTP request.
 * Sensitive headers, including Cookie and Authorization, are never included.
 * Cookies are attached separately, and only when the site allows them.
 *
 * @param {dw.system.Request} request - The HTTP request
 * @return {Object} - The headers as an object
 */
function getHeaders(request) {
    var headers = {};

    if (!request || !request.httpHeaders || typeof request.httpHeaders.keySet !== 'function') {
        return headers;
    }

    forEach(request.httpHeaders.keySet(), function (httpHeader) {
        if (!isSensitiveHeader(httpHeader)) {
            headers[httpHeader] = request.httpHeaders.get(httpHeader);
        }
    });

    return headers;
}

/**
 * HTTP request information attached to a Sentry event.
 *
 * @param {dw.system.Request} request - The HTTP request
 * @param {boolean} [sendDefaultPii] - When false, the remote address is omitted
 * @constructor
 */
function SentryRequest(request, sendDefaultPii) {
    if (!request) {
        return;
    }

    this.method = request.httpMethod;
    this.url = scrubUrl(request.httpURL ? String(request.httpURL) : '');
    this.query_string = scrubQueryString(request.httpQueryString);
    this.headers = getHeaders(request);
    this.env = {};

    if (sendDefaultPii !== false && request.httpRemoteAddress) {
        this.env.REMOTE_ADDR = request.httpRemoteAddress;
    }
}

module.exports = SentryRequest;
