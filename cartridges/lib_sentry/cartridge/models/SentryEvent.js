'use strict';

var VALID_LEVELS = ['fatal',
    'error',
    'warning',
    'info',
    'debug'];

var ENVIRONMENT_MAPPING = {
    0: 'development',
    1: 'staging',
    2: 'production'
};

/**
 * Reads the instance type as a number.
 * getInstanceType() is an enum on Commerce Cloud and a number on some runtimes.
 *
 * @return {number|null} - The instance type
 */
function readInstanceType() {
    try {
        var getInstanceType = require('dw/system/System').getInstanceType;
        var instanceType = getInstanceType();

        if (instanceType && typeof instanceType.valueOf === 'function') {
            return instanceType.valueOf();
        }

        return instanceType;
    } catch (e) {
        return null;
    }
}

/**
 * Site id for the tags interface. Missing outside a storefront request.
 *
 * @return {string|null} - The site id
 */
function readSiteId() {
    try {
        var currentSite = require('dw/system/Site').getCurrent();

        return currentSite && currentSite.ID ? currentSite.ID : null;
    } catch (e) {
        return null;
    }
}

/**
 * Whether the shopper IP and request address may be attached.
 * A missing preference keeps the historical behavior and sends them.
 *
 * @return {boolean} - Whether default PII is allowed
 */
function allowDefaultPii() {
    try {
        var helper = require('*/cartridge/scripts/helpers/sentryHelper');

        if (typeof helper.getSendDefaultPii === 'function') {
            return helper.getSendDefaultPii() !== false;
        }
    } catch (e) {
        return true;
    }

    return true;
}

/**
 * Builds the exception interface. The stack is frames, not part of the message.
 *
 * @param {Error} error - The error
 * @return {Object} - The exception interface
 */
function buildException(error) {
    var parseStack = require('*/cartridge/scripts/util/stacktrace').parseStack;
    var frames = parseStack(error.stack);
    var value = {
        type: error.name || (error.constructor && error.constructor.name) || 'Error',
        value: error.message || '',
        stacktrace: {
            frames: frames
        },
        mechanism: {
            type: 'generic',
            handled: true
        }
    };

    return {
        values: [value],
        rawStack: frames.length ? null : (error.stack || null)
    };
}

/**
 * The model representing a Sentry event.
 *
 * @param {Object} data - The event data
 * @param {number} data.eventType - The event type
 * @param {string} data.level - The error severity
 * @param {Error} [data.error] - The error
 * @param {string} [data.message] - The message, for message events
 * @param {string} data.release - The release version
 * @constructor
 */
function SentryEvent(data) {
    if (!data || !data.release || (!data.error && !data.message)) {
        return;
    }

    var SentryId = require('*/cartridge/models/SentryId');
    var SentryUser = require('*/cartridge/models/SentryUser');
    var SentryRequest = require('*/cartridge/models/SentryRequest');
    var SentryBreadcrumb = require('*/cartridge/models/SentryBreadcrumb');
    var sentryConfig = require('*/cartridge/config/sentry');
    var currentRequest = typeof request !== 'undefined' ? request : null;
    var sendDefaultPii = allowDefaultPii();
    var tags = {};
    var siteId = readSiteId();

    if (data.error) {
        Object.defineProperty(this, 'error', {
            value: data.error,
            enumerable: false
        });
    }

    this.event_id = new SentryId(null).toString();
    this.timestamp = Math.round(Date.now() / 1000);
    this.platform = 'javascript';
    this.release = data.release;
    this.environment = ENVIRONMENT_MAPPING[readInstanceType()] || 'unknown';
    this.sdk = {
        name: sentryConfig['sentry-client'].name,
        version: sentryConfig['sentry-client'].version
    };
    this.contexts = {
        runtime: {
            name: 'SFCC',
            type: 'javascript'
        },
        app: {
            app_name: 'link_sentry',
            app_version: sentryConfig['code-version']
        }
    };

    if (currentRequest) {
        this.transaction = currentRequest.httpPath;
        this.server_name = currentRequest.httpHost;

        if (currentRequest.locale) {
            tags.locale = String(currentRequest.locale);
        }
    }

    if (siteId) {
        tags.site_id = siteId;
    }

    this.tags = tags;

    if (data.level && VALID_LEVELS.indexOf(data.level) >= 0) {
        this.level = data.level;
    } else {
        this.level = SentryEvent.LEVEL_FATAL;
    }

    if (data.eventType === SentryEvent.TYPE_MESSAGE || (!data.error && data.message)) {
        this.message = {
            formatted: String(data.message)
        };
    } else if (data.error) {
        var exception = buildException(data.error);

        this.exception = {
            values: exception.values
        };

        if (exception.rawStack) {
            this.extra = {
                stack: exception.rawStack
            };
        }
    }

    if (currentRequest) {
        var ipAddress = sendDefaultPii ? currentRequest.httpRemoteAddress : null;
        var customer = currentRequest.session ? currentRequest.session.customer : null;

        this.user = new SentryUser(ipAddress, customer);
        this.request = new SentryRequest(currentRequest, sendDefaultPii);
        this.breadcrumbs = new SentryBreadcrumb(currentRequest);
    }
}

SentryEvent.LEVEL_FATAL = 'fatal';
SentryEvent.LEVEL_ERROR = 'error';
SentryEvent.LEVEL_WARNING = 'warning';
SentryEvent.LEVEL_INFO = 'info';
SentryEvent.LEVEL_DEBUG = 'debug';
SentryEvent.ERROR_TYPE_UNKNOWN = 'unknown_error';
SentryEvent.ERROR_TYPE_SYNTAX_ERROR = 'SyntaxError';
SentryEvent.ERROR_TYPE_TYPE_SECURITY_VIOLATION = 'security_violation';
SentryEvent.TYPE_EXCEPTION = 0;
SentryEvent.TYPE_MESSAGE = 1;

module.exports = SentryEvent;
