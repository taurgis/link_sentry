'use strict';

/**
 * Header names that are removed from every event.
 * Comparison is case-insensitive.
 * @type {Object.<string, boolean>}
 */
var SENSITIVE_HEADERS = {
    authorization: true,
    'proxy-authorization': true,
    cookie: true,
    'set-cookie': true,
    'x-api-key': true,
    'x-auth-token': true,
    'x-csrf-token': true,
    'x-xsrf-token': true
};

/**
 * Query parameter names whose values are replaced with [Filtered].
 * @type {Object.<string, boolean>}
 */
var SENSITIVE_QUERY = {
    password: true,
    passwd: true,
    pwd: true,
    secret: true,
    token: true,
    access_token: true,
    refresh_token: true,
    id_token: true,
    api_key: true,
    apikey: true,
    client_secret: true,
    creditcard: true,
    credit_card: true,
    cardnumber: true,
    cvv: true,
    cvc: true,
    ssn: true
};

/**
 * Decodes a query name. A malformed escape sequence is returned unchanged.
 *
 * @param {string} value - The raw query name
 * @return {string} - The decoded name
 */
function safeDecode(value) {
    try {
        return decodeURIComponent(value.replace(/\+/g, ' '));
    } catch (e) {
        return value;
    }
}

/**
 * Returns true when a header must not be sent to Sentry.
 *
 * @param {string} name - The header name
 * @return {boolean} - Whether the header is sensitive
 */
function isSensitiveHeader(name) {
    return !!SENSITIVE_HEADERS[String(name).toLowerCase()];
}

/**
 * Replaces values of sensitive query parameters.
 *
 * @param {string|null} queryString - The raw query string, without a leading "?"
 * @return {string|null} - The scrubbed query string
 */
function scrubQueryString(queryString) {
    if (!queryString) {
        return queryString;
    }

    var parts = String(queryString).split('&');
    var scrubbed = [];
    var index;

    for (index = 0; index < parts.length; index += 1) {
        var part = parts[index];
        var separator = part.indexOf('=');
        var rawName = separator >= 0 ? part.substring(0, separator) : part;
        var name = safeDecode(rawName).toLowerCase();

        if (SENSITIVE_QUERY[name]) {
            scrubbed.push(rawName + '=[Filtered]');
        } else {
            scrubbed.push(part);
        }
    }

    return scrubbed.join('&');
}

/**
 * Scrubs the query string of an absolute or relative URL.
 *
 * @param {string} url - The URL
 * @return {string} - The URL with sensitive query values removed
 */
function scrubUrl(url) {
    if (!url) {
        return url;
    }

    var value = String(url);
    var separator = value.indexOf('?');

    if (separator === -1) {
        return value;
    }

    var path = value.substring(0, separator);
    var remainder = value.substring(separator + 1);
    var hash = remainder.indexOf('#');
    var query = hash === -1 ? remainder : remainder.substring(0, hash);
    var fragment = hash === -1 ? '' : remainder.substring(hash);

    return path + '?' + scrubQueryString(query) + fragment;
}

module.exports = {
    isSensitiveHeader: isSensitiveHeader,
    scrubQueryString: scrubQueryString,
    scrubUrl: scrubUrl
};
