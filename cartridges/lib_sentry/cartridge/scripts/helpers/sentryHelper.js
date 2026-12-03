'use strict';

var Logger = require('dw/system/Logger').getLogger('sentry');
var SentryId = require('*/cartridge/models/SentryId');

var DSN_PREFERENCE = 'sentryDSN';
var PROJECT_NAME_PREFERENCE = 'sentryProjectID';
var COOKIES_PREFERENCE = 'sentryCookiesEnabled';
var SAMPLE_RATE_PREFERENCE = 'sentrySampleRate';
var PII_PREFERENCE = 'sentrySendDefaultPii';
var ENVIRONMENT_PREFERENCE = 'sentryEnvironment';
var IGNORE_PREFERENCE = 'sentryIgnoreErrors';
var DENY_PREFERENCE = 'sentryDenyUrls';
var TRACES_PREFERENCE = 'sentryTracesSampleRate';
var RELEASE_HEALTH_PREFERENCE = 'sentryReleaseHealth';
var TUNNEL_PREFERENCE = 'sentryTunnelEnabled';

/**
 * Fetches a Site Preference, if it has been cached fetch it from the cache.
 * @param {string} key - The key of the Site Preference
 * @return {Object} - The Site Preference
 */
function getCachedPreference(key) {
    var configCache = require('dw/system/CacheMgr').getCache('sentryConfig');

    Logger.debug('Sentry :: Fetching {0}.', key);

    return configCache.get(key, function () {
        var currentSite = require('dw/system/Site').getCurrent();

        Logger.debug('Sentry :: Fetching {0} from the Site Preference.', key);

        return currentSite.getCustomPreferenceValue(key);
    });
}

/**
 * Stores a Sentry ID in the cache.
 * @param {SentryId} sentryId - The Sentry ID
 */
function storeEventID(sentryId) {
    if (!sentryId) {
        return;
    }

    var configCache = require('dw/system/CacheMgr').getCache('sentryConfig');
    var key = request.session.sessionID + 'lastEventID';
    Logger.debug('Sentry :: Storing last Event ID in cache under key {0}.', key);

    configCache.put(key, sentryId.uuid);
}

/**
 * Gets the last known event ID from the cache.
 * @return {SentryId} - The Sentry ID
 */
function getLastEventID() {
    var configCache = require('dw/system/CacheMgr').getCache('sentryConfig');
    var key = request.session.sessionID + 'lastEventID';

    Logger.debug('Sentry :: Fetching last Event ID in cache under key {0}.', key);

    /**
     * @type {string}
     */
    var result = configCache.get(request.session.sessionID + 'lastEventID');

    if (result) {
        return new SentryId(result);
    }

    return null;
}

/**
 * Gets the Public Key (DSN) URL from the Site Preference. First try to fetch it from
 * the cache, if it is not in there get it from the preference and store it.
 *
 * @return {string|Object} - The DSN URL
 */
function getDSN() {
    return getCachedPreference(DSN_PREFERENCE);
}

/**
 * Gets wether or not it is allowed to send cookie data to Sentry.
 *
 * @return {string|Object} - The DSN URL
 */
function getCookiesAllowed() {
    return getCachedPreference(COOKIES_PREFERENCE);
}

/**
 * Gets the project ID for Sentry. First try to fetch it from
 * the cache, if it is not in there get it from the preference and store it.
 *
 * @return {string|Object} - The project ID
 */
function getProjectName() {
    return getCachedPreference(PROJECT_NAME_PREFERENCE);
}

/**
 * Builds the release name shared by the server and browser SDKs.
 *
 * @param {string} projectName - The project name preference
 * @param {string} codeVersion - The code version from sentry.json
 * @return {string} - The release
 */
function buildRelease(projectName, codeVersion) {
    if (projectName) {
        return projectName + '@' + codeVersion;
    }

    return codeVersion;
}

/**
 * Fraction of events to send. An empty preference sends every event.
 *
 * @return {number} - A rate from 0 to 1
 */
function getSampleRate() {
    var value = getCachedPreference(SAMPLE_RATE_PREFERENCE);

    if (value === null || value === undefined || value === '') {
        return 1;
    }

    var rate = Number(value);

    if (Number.isNaN(rate) || rate < 0 || rate > 1) {
        Logger.debug('Sentry :: Ignoring sample rate {0}. Sending every event.', value);

        return 1;
    }

    return rate;
}

/**
 * Environment name from the site preference.
 * An empty preference means the caller should use the instance type.
 *
 * @return {string|null} - The environment, or null when it is not set
 */
function getEnvironment() {
    var value = getCachedPreference(ENVIRONMENT_PREFERENCE);

    if (value === null || value === undefined || value === '') {
        return null;
    }

    return String(value);
}

/**
 * Patterns that drop an event when its message contains one of them.
 *
 * @return {string[]} - The patterns
 */
function getIgnoreErrors() {
    var splitPatterns = require('../util/filters').splitPatterns;

    return splitPatterns(getCachedPreference(IGNORE_PREFERENCE));
}

/**
 * Patterns that drop an event when its URL or stack filename contains one of them.
 *
 * @return {string[]} - The patterns
 */
function getDenyUrls() {
    var splitPatterns = require('../util/filters').splitPatterns;

    return splitPatterns(getCachedPreference(DENY_PREFERENCE));
}

/**
 * Fraction of transactions to send. An empty preference sends none.
 *
 * @return {number} - A rate from 0 to 1
 */
function getTracesSampleRate() {
    var value = getCachedPreference(TRACES_PREFERENCE);
    var rate;

    if (value === null || value === undefined || value === '') {
        return 0;
    }

    rate = Number(value);

    if (Number.isNaN(rate) || rate < 0 || rate > 1) {
        return 0;
    }

    return rate;
}

/**
 * Whether release-health sessions are sent.
 * An empty preference leaves them off, so a request does not gain an extra call.
 *
 * @return {boolean} - Whether release health is enabled
 */
function getReleaseHealthEnabled() {
    var value = getCachedPreference(RELEASE_HEALTH_PREFERENCE);

    return value === true || value === 'true';
}

/**
 * Whether the browser SDK should post through the storefront tunnel.
 *
 * @return {boolean} - Whether the tunnel is enabled
 */
function getTunnelEnabled() {
    var value = getCachedPreference(TUNNEL_PREFERENCE);

    return value === true || value === 'true';
}

/**
 * Whether the shopper IP and cookies may be sent.
 * An empty preference keeps the historical behavior and allows them.
 *
 * @return {boolean} - Whether default PII is enabled
 */
function getSendDefaultPii() {
    var value = getCachedPreference(PII_PREFERENCE);

    if (value === null || value === undefined) {
        return true;
    }

    return !!value;
}

/**
 * Reads a Retry-After header. HTTPClient.getResponseHeader returns a string.
 * A list is still accepted so older mocks keep working.
 *
 * @param {dw.net.HTTPClient} client - The HTTP client
 * @return {string|number|null} - The header value
 */
function readRetryAfter(client) {
    if (!client || typeof client.getResponseHeader !== 'function') {
        return null;
    }

    var value = client.getResponseHeader('Retry-After');

    if (value === null || value === undefined) {
        return null;
    }

    if (typeof value === 'string' || typeof value === 'number') {
        return value;
    }

    if (typeof value.get === 'function' && value.length > 0) {
        return value.get(0);
    }

    return null;
}

/**
 * Converts a Retry-After value into seconds. A missing or invalid value waits 180 seconds.
 *
 * @param {string|number|null} value - The header value
 * @return {number} - Seconds to wait
 */
function retryAfterSeconds(value) {
    if (value === null || value === undefined || value === '') {
        return 180;
    }

    var numeric = Number(value);
    var trimmed = String(value).replace(/^\s+|\s+$/g, '');

    if (trimmed !== '' && !Number.isNaN(numeric) && Number.isFinite(numeric)) {
        return numeric;
    }

    var parsedDate = Date.parse(value);

    if (!Number.isNaN(parsedDate)) {
        var seconds = Math.round((parsedDate - Date.now()) / 1000);

        return seconds > 0 ? seconds : 0;
    }

    return 180;
}

/**
 * Returns true when this event is inside the configured sample rate.
 *
 * @param {number} sampleRate - The rate from 0 to 1
 * @return {boolean} - Whether the event should be sent
 */
function passesSampleRate(sampleRate) {
    var rate = sampleRate === undefined || sampleRate === null ? 1 : Number(sampleRate);

    if (Number.isNaN(rate) || rate >= 1) {
        return true;
    }

    if (rate <= 0) {
        return false;
    }

    return Math.random() < rate;
}

/**
 * Reads the DSN and sample rate from either a DSN string or a SentryOptions object.
 *
 * @param {string|Object} dsnOrOptions - The DSN or the options
 * @return {{dsn: string, sampleRate: number}} - The call settings
 */
function resolveCallOptions(dsnOrOptions) {
    if (dsnOrOptions && typeof dsnOrOptions === 'object') {
        return {
            dsn: dsnOrOptions.dsn,
            sampleRate: dsnOrOptions.sampleRate
        };
    }

    return {
        dsn: dsnOrOptions,
        sampleRate: 1
    };
}

/**
 * Set the amount of seconds we should stop trying to send events to Sentry.
 *
 * Note: This is a helper function to manage the Retry-After header.
 *
 * @param {number} seconds - The amount of seconds to stop sending events
 */
function blockSendingEvents(seconds) {
    var configCache = require('dw/system/CacheMgr').getCache('sentryConfig');
    var currentDateTime = new Date();

    currentDateTime.setSeconds(currentDateTime.getSeconds() + seconds);

    Logger.debug('Sentry :: We will stop sending requests until {0}.', currentDateTime);

    configCache.put('retryAfter', currentDateTime.getTime());
}

/**
 * Checks if we are allowed to send a request to Sentry.
 *
 * @return {boolean} - Wether or not we can send an event
 */
function canSendEvent() {
    var configCache = require('dw/system/CacheMgr').getCache('sentryConfig');
    var retryAfter = configCache.get('retryAfter');

    Logger.debug('Sentry :: Checking if we can send events to Sentry.');

    if (retryAfter) {
        var currentDateTime = Date.now();

        Logger.debug(
            'Sentry :: Recently had a Retry-After header, which was set until {0}. Current Time is {1}, so result is {2}.',
            new Date(retryAfter),
            new Date(currentDateTime),
            currentDateTime > retryAfter
        );

        return currentDateTime > retryAfter;
    }

    return true;
}

/**
 * Reads the HTTP status from a failed service result.
 *
 * @param {dw.svc.Service} service - The service that was called
 * @param {dw.svc.Result} result - The service result
 * @return {number|null} - The status code
 */
function readStatusCode(service, result) {
    var client = null;

    try {
        client = service.getClient();
    } catch (e) {
        client = null;
    }

    if (client && client.statusCode) {
        return client.statusCode;
    }

    return result && result.error ? result.error : null;
}

/**
 * Honors a 429 from Sentry by pausing later sends.
 *
 * @param {dw.svc.Service} service - The service that was called
 * @param {dw.svc.Result} result - The service result
 */
function handleFailure(service, result) {
    var statusCode = readStatusCode(service, result);

    Logger.debug('Sentry :: Sentry returned an error: {0}.', statusCode);

    if (statusCode === 429) {
        Logger.debug('Sentry :: Sentry is under maintenance, or our DSN has reached its monthly limit.');

        var client = null;

        try {
            client = service.getClient();
        } catch (e) {
            client = null;
        }

        var retryHeaderValue = readRetryAfter(client);
        var waitSeconds = retryAfterSeconds(retryHeaderValue);

        Logger.debug('Sentry :: Sentry is sending Retry-After with a value of {0}.', retryHeaderValue);
        blockSendingEvents(waitSeconds);
        Logger.debug('Sentry :: Sentry received error {0}.', result && result.errorMessage);
    }
}

/**
 * Posts a prepared envelope and keeps the accepted id.
 *
 * @param {string} eventId - The id generated for this envelope
 * @param {string} dsn - The DSN
 * @param {Object[]} items - The envelope items
 * @return {SentryId|null} - The Sentry event id
 */
function sendEnvelope(eventId, dsn, items) {
    var serializeEnvelope = require('../util/envelope').serializeEnvelope;
    var sentryConfig = require('*/cartridge/config/sentry');
    var sentryService;
    var body;
    var service;
    var result;

    if (!eventId || !dsn || !items || !items.length || !canSendEvent()) {
        return null;
    }

    body = serializeEnvelope(eventId, dsn, {
        name: sentryConfig['sentry-client'].name,
        version: sentryConfig['sentry-client'].version
    }, items);
    sentryService = require('*/cartridge/scripts/services/sentryService');
    service = sentryService.postRaw(dsn, body, eventId);
    result = service.call();

    if (result && result.ok) {
        storeEventID(result.object);

        return result.object;
    }

    handleFailure(service, result);

    return null;
}

/**
 * Forwards a browser envelope to the configured DSN.
 * The envelope is refused unless its DSN is the site DSN.
 *
 * @param {string} body - The envelope body
 * @return {{status: number, text: string}} - The status to return to the browser
 */
function forwardTunnel(body) {
    var acceptTunnel = require('../util/tunnel').acceptTunnel;
    var decision = acceptTunnel(body, getDSN());
    var service;
    var result;
    var client = null;

    if (!decision.ok) {
        return {
            status: decision.status,
            text: '{}'
        };
    }

    service = require('*/cartridge/scripts/services/sentryService').postRaw(getDSN(), body, null);
    result = service.call();

    try {
        client = service.getClient();
    } catch (e) {
        client = null;
    }

    if (result && result.ok) {
        return {
            status: client && client.statusCode ? client.statusCode : 200,
            text: client && client.text ? client.text : '{}'
        };
    }

    handleFailure(service, result);

    return {
        status: client && client.statusCode ? client.statusCode : 502,
        text: '{}'
    };
}

/**
 * Logs an exception in sentry.
 * The second argument may be a DSN string or a SentryOptions object.
 *
 * @param {Object} sentryEvent - The Sentry Event to send
 * @param {string|Object} dsnOrOptions - The DSN, or options carrying the DSN and sample rate
 * @param {Object[]} [extraItems] - Items that share this envelope, such as a session
 *
 * @returns {SentryId|null} - The Sentry Event ID
 */
function sendEvent(sentryEvent, dsnOrOptions, extraItems) {
    var callOptions = resolveCallOptions(dsnOrOptions);

    if (empty(sentryEvent) || !canSendEvent()) {
        return null;
    }

    if (!passesSampleRate(callOptions.sampleRate)) {
        Logger.debug(
            'Sentry :: Event {0} dropped by sample rate {1}.',
            sentryEvent.event_id,
            callOptions.sampleRate
        );

        return null;
    }

    var sentryService = require('*/cartridge/scripts/services/sentryService');
    var sentryServiceRequest = sentryService.sentryEvent(sentryEvent, callOptions.dsn, extraItems);
    var result = sentryServiceRequest.call();

    if (result && result.ok) {
        storeEventID(result.object);

        return result.object;
    }

    handleFailure(sentryServiceRequest, result);

    return null;
}

module.exports = {
    getDSN: getDSN,
    getProjectName: getProjectName,
    buildRelease: buildRelease,
    getSampleRate: getSampleRate,
    getSendDefaultPii: getSendDefaultPii,
    getEnvironment: getEnvironment,
    getIgnoreErrors: getIgnoreErrors,
    getDenyUrls: getDenyUrls,
    getTracesSampleRate: getTracesSampleRate,
    getReleaseHealthEnabled: getReleaseHealthEnabled,
    getTunnelEnabled: getTunnelEnabled,
    getCookiesAllowed: getCookiesAllowed,
    sendEvent: sendEvent,
    sendEnvelope: sendEnvelope,
    forwardTunnel: forwardTunnel,
    getLastEventID: getLastEventID
};
