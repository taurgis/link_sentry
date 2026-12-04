'use strict';

var Site = require('dw/system/Site');

/**
 * Reads the current site id.
 *
 * @return {string} - The site id, or an empty string when no site is current
 */
function currentSiteId() {
    var site;

    try {
        site = Site.getCurrent();
    } catch (e) {
        return '';
    }

    if (!site || typeof site.getID !== 'function') {
        return '';
    }

    return site.getID() || '';
}

/**
 * Request facts that are safe to attach to a Sentry event.
 * The path has no query string. Headers, cookies, and the remote address are omitted.
 *
 * @return {Object} - method, path, siteId, and whether the call is SCAPI
 */
function safeRequestContext() {
    var method = '';
    var path = '';
    var scapi = false;

    if (typeof request !== 'undefined' && request) {
        method = request.httpMethod ? String(request.httpMethod) : '';
        path = request.httpPath ? String(request.httpPath) : '';
        scapi = typeof request.isSCAPI === 'function' && request.isSCAPI();
    }

    return {
        method: method,
        path: path,
        siteId: currentSiteId(),
        scapi: scapi
    };
}

module.exports = {
    safeRequestContext: safeRequestContext
};
