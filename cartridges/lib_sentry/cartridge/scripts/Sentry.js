'use strict';

var SentryEvent = require('*/cartridge/models/SentryEvent');
var SentryOptions = require('*/cartridge/models/SentryOptions');
var sentryHelper = require('*/cartridge/scripts/helpers/sentryHelper');
var SentryConfig = require('*/cartridge/config/sentry');
var scope = require('./util/scope');
var filters = require('./util/filters');
var telemetry = require('./telemetry');

var BEFORE_SEND_HOOK = 'com.sentry.beforesend';
var DEFAULT_OPTIONS = new SentryOptions({
    dsn: sentryHelper.getDSN(),
    release: typeof sentryHelper.buildRelease === 'function'
        ? sentryHelper.buildRelease(sentryHelper.getProjectName(), SentryConfig['code-version'])
        : sentryHelper.getProjectName() + '@' + SentryConfig['code-version'],
    sampleRate: typeof sentryHelper.getSampleRate === 'function' ? sentryHelper.getSampleRate() : 1,
    tracesSampleRate: typeof sentryHelper.getTracesSampleRate === 'function'
        ? sentryHelper.getTracesSampleRate()
        : 0,
    sendDefaultPii: typeof sentryHelper.getSendDefaultPii === 'function'
        ? sentryHelper.getSendDefaultPii()
        : true
});

/**
 * Reads a list preference. A helper from an older stub returns an empty list.
 *
 * @param {string} methodName - The helper method
 * @return {string[]} - The patterns
 */
function listPreference(methodName) {
    if (typeof sentryHelper[methodName] !== 'function') {
        return [];
    }

    return sentryHelper[methodName]() || [];
}

/**
 * Processes and preprocesses the SentryEvent before it is sent to Sentry
 * @param {SentryEvent} sentryEvent - The Sentry Event
 *
 * @return {SentryId|null} - The Sentry Event ID
 */
function processEventCall(sentryEvent) {
    var currentSentryEvent = sentryEvent;
    var extraItems = [];

    this.options.getEventProcessors()
        .forEach(function (eventProcessor) {
            if (currentSentryEvent) {
                currentSentryEvent = eventProcessor.process(currentSentryEvent);
            }
        });

    if (currentSentryEvent) {
        var HookMgr = require('dw/system/HookMgr');

        scope.applyScope(currentSentryEvent);

        if (HookMgr.hasHook(BEFORE_SEND_HOOK)) {
            currentSentryEvent = HookMgr.callHook(BEFORE_SEND_HOOK, 'beforeSend', currentSentryEvent);

            if (!currentSentryEvent) {
                return null;
            }
        }

        if (filters.isIgnored(currentSentryEvent, listPreference('getIgnoreErrors'))
            || filters.isDenied(currentSentryEvent, listPreference('getDenyUrls'))) {
            return null;
        }

        if (currentSentryEvent.exception && telemetry.releaseHealthEnabled()) {
            extraItems.push(telemetry.buildSession('crashed', this.options));
        }

        return sentryHelper.sendEvent(currentSentryEvent, this.options, extraItems);
    }

    return null;
}

/**
 * The Sentry SFCC SDK Client.
 *
 * To use this SDK, call the {@link init} function as early as possible in the
 * main entry module. To set context information or send manual events, use the
 * provided methods.
 *
 * @example
 * ```
 *
 * var Sentry = require('*\/cartridge/scripts/Sentry');
 *
 * Sentry.init();
 * Sentry.captureException(new Error('Good bye'));
 * ```
 *
 *
 * @example
 * ```
 * var Sentry = require('*\/cartridge/scripts/Sentry');
 *
 * Sentry.init({
 *   dsn: '__DSN__',
 *   // ...
 * });
 *
 * Sentry.captureException(new Error('Good bye'));
 * ```
 *
 * @example
 * ```
 * var Sentry = require('*\/cartridge/scripts/Sentry');
 * Sentry.captureMessage('Hello, world!');
 * Sentry.captureException(new Error('Good bye'));
 * Sentry.captureEvent(new SentryEvent({
 *     message: 'Manual',
 *     // ...
 * });
 * ```
 */
function Sentry() {
    this.initialized = false;
}

/**
 * Attaches Sentry.logger.trace through Sentry.logger.fatal.
 *
 * @param {Sentry} client - The client
 */
function installLogger(client) {
    var target = client;

    target.logger = {
        trace: function (message) {
            return client.captureLog(message, 'trace');
        },
        debug: function (message) {
            return client.captureLog(message, 'debug');
        },
        info: function (message) {
            return client.captureLog(message, 'info');
        },
        warn: function (message) {
            return client.captureLog(message, 'warn');
        },
        error: function (message) {
            return client.captureLog(message, 'error');
        },
        fatal: function (message) {
            return client.captureLog(message, 'fatal');
        }
    };
}

/**
 * Initializes Sentry with the given options. If no options are passed the default
 * options will be used.
 *
 * @param {SentryOptions|null|undefined} sentryOptions - The Sentry Options
 * @return {Sentry} - Sentry instance
 */
Sentry.prototype.init = function (sentryOptions) {
    this.options = sentryOptions ? new SentryOptions(sentryOptions) : DEFAULT_OPTIONS;
    this.initialized = true;

    return this;
};

/**
 * Returns the options of the Sentry instance. If not initialized, the default options will be used.
 *
 * @return {SentryOptions} - The current options
 */
Sentry.prototype.getOptions = function () {
    if (!this.initialized) {
        this.init(DEFAULT_OPTIONS);
    }

    return this.options;
};

/**
 * Captures the message.
 *
 * @param {string} message - The message to send.
 * @param {string} [level] - fatal, error, warning, info, or debug. Defaults to info.
 * @return {SentryId} - The Id (SentryId object) of the event
 */
Sentry.prototype.captureMessage = function (message, level) {
    if (!this.initialized) {
        this.init(DEFAULT_OPTIONS);
    }

    var chosenLevel = level || SentryEvent.LEVEL_INFO;

    if (chosenLevel && SentryEvent.LEVEL_FATAL
        && ['fatal', 'error', 'warning', 'info', 'debug'].indexOf(chosenLevel) < 0) {
        chosenLevel = SentryEvent.LEVEL_INFO;
    }

    var sentryEvent = new SentryEvent({
        eventType: SentryEvent.TYPE_MESSAGE,
        release: this.options.release,
        message: message,
        level: chosenLevel
    });

    return processEventCall.call(this, sentryEvent);
};

/**
 * Captures an exception event and sends it to Sentry.
 *
 * @param {Error} error - An exception-like object.
 * @returns {SentryId|null} - The event id
 */
Sentry.prototype.captureException = function (error) {
    if (!this.initialized) {
        this.init(DEFAULT_OPTIONS);
    }

    var sentryEvent = new SentryEvent({
        error: error,
        eventType: SentryEvent.TYPE_EXCEPTION,
        release: this.options.release,
        level: SentryEvent.LEVEL_ERROR
    });

    return processEventCall.call(this, sentryEvent);
};

/**
 * Captures the event.
 *
 * @param {SentryEvent} sentryEvent - the event
 * @returns {SentryId} - The Id (SentryId object) of the event
 */
Sentry.prototype.captureEvent = function (sentryEvent) {
    if (!this.initialized) {
        this.init(DEFAULT_OPTIONS);
    }

    return processEventCall.call(this, sentryEvent);
};

/**
 * Fetch the last Event ID returned by Sentry.
 *
 * @returns {SentryId} - The last know Event ID returned by Sentry.
 */
Sentry.prototype.getLastEventID = function () {
    var lastEventId = sentryHelper.getLastEventID();

    if (lastEventId) {
        return lastEventId;
    }

    return null;
};

/**
 * Sets a tag on the current request.
 *
 * @param {string} key - The tag name
 * @param {string} value - The tag value
 * @return {Sentry} - This client
 */
Sentry.prototype.setTag = function (key, value) {
    scope.setTag(key, value);

    return this;
};

/**
 * Sets an extra value on the current request.
 *
 * @param {string} key - The extra name
 * @param {*} value - The extra value
 * @return {Sentry} - This client
 */
Sentry.prototype.setExtra = function (key, value) {
    scope.setExtra(key, value);

    return this;
};

/**
 * Sets the user on the current request.
 *
 * @param {Object|null} user - id, email, username, and ip_address
 * @return {Sentry} - This client
 */
Sentry.prototype.setUser = function (user) {
    scope.setUser(user);

    return this;
};

/**
 * Sets the fingerprint used to group the next events.
 *
 * @param {string[]} parts - The fingerprint parts
 * @return {Sentry} - This client
 */
Sentry.prototype.setFingerprint = function (parts) {
    scope.setFingerprint(parts);

    return this;
};

/**
 * Adds a breadcrumb for the current request.
 *
 * @param {Object} breadcrumb - The breadcrumb
 * @return {Sentry} - This client
 */
Sentry.prototype.addBreadcrumb = function (breadcrumb) {
    scope.addBreadcrumb(breadcrumb);

    return this;
};

/**
 * Runs a callback with a scope that is restored when it returns.
 * The callback is synchronous. SFCC script has no async context to carry a scope.
 *
 * @param {Function} callback - The callback
 * @return {*} - The callback result
 */
Sentry.prototype.withScope = function (callback) {
    return scope.withScope(callback);
};

/**
 * Clears tags, extras, user, breadcrumbs, and fingerprint for this request.
 *
 * @return {Sentry} - This client
 */
Sentry.prototype.clearScope = function () {
    scope.clearScope();

    return this;
};

/**
 * Starts a transaction. A traces sample rate of 0 returns a span that does not send.
 *
 * @param {Object} options - name and op
 * @return {Object} - The span
 */
Sentry.prototype.startTransaction = function (options) {
    if (!this.initialized) {
        this.init(DEFAULT_OPTIONS);
    }

    return telemetry.startTransaction(options, this.getOptions());
};

/**
 * Measures a synchronous call. Use op sfcc.controller or sfcc.service.
 *
 * @param {string} name - The span name
 * @param {string} op - The span operation
 * @param {Function} callback - The work to measure
 * @return {*} - The callback result
 */
Sentry.prototype.trace = function (name, op, callback) {
    if (!this.initialized) {
        this.init(DEFAULT_OPTIONS);
    }

    return telemetry.trace(name, op, callback, this.getOptions());
};

/**
 * Sends one structured log.
 *
 * @param {string} message - The log body
 * @param {string} [level] - trace, debug, info, warn, error, or fatal
 * @return {SentryId|null} - The envelope id
 */
Sentry.prototype.captureLog = function (message, level) {
    if (!this.initialized) {
        this.init(DEFAULT_OPTIONS);
    }

    return telemetry.captureLog(message, level, this.getOptions());
};

/**
 * Sends one healthy release-health session.
 * Does nothing when sentryReleaseHealth is off.
 *
 * @return {SentryId|null} - The envelope id
 */
Sentry.prototype.recordSession = function () {
    if (!this.initialized) {
        this.init(DEFAULT_OPTIONS);
    }

    return telemetry.recordSession(this.getOptions());
};

var sentryClient = new Sentry();

installLogger(sentryClient);

module.exports = sentryClient;
