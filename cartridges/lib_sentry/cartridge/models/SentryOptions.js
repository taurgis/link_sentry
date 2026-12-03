'use strict';

var DuplicateEventProcessor = require('*/cartridge/scripts/processors/duplicateEventProcessor');
var CookieProcessor = require('*/cartridge/scripts/processors/cookieProcessor');

/**
 * Reads a sample rate in the range 0 to 1. Anything else sends every event.
 *
 * @param {number|string|null|undefined} sampleRate - The configured rate
 * @return {number} - The rate that will be applied
 */
function normalizeSampleRate(sampleRate) {
    if (sampleRate === undefined || sampleRate === null || sampleRate === '') {
        return 1;
    }

    var rate = Number(sampleRate);

    if (Number.isNaN(rate) || rate < 0 || rate > 1) {
        return 1;
    }

    return rate;
}

/**
 * Reads a traces sample rate. An empty value sends no transactions.
 *
 * @param {number|string|null|undefined} sampleRate - The configured rate
 * @return {number} - The rate that will be applied
 */
function normalizeTracesSampleRate(sampleRate) {
    if (sampleRate === undefined || sampleRate === null || sampleRate === '') {
        return 0;
    }

    var rate = Number(sampleRate);

    if (Number.isNaN(rate) || rate < 0 || rate > 1) {
        return 0;
    }

    return rate;
}

/**
 * Sentry SDK options.
 *
 * @param {Object} config - The configuration
 * @param {string} config.dsn - The DSN
 * @param {string} config.release - The release
 * @param {number} [config.sampleRate] - Fraction of events to send, from 0 to 1
 * @param {number} [config.tracesSampleRate] - Fraction of transactions to send, from 0 to 1
 * @param {boolean} [config.sendDefaultPii] - Whether to attach the shopper IP and cookies
 * @constructor
 */
function SentryOptions(config) {
    this.dsn = config.dsn;
    this.release = config.release;
    this.sampleRate = normalizeSampleRate(config.sampleRate);
    this.tracesSampleRate = normalizeTracesSampleRate(config.tracesSampleRate);
    this.sendDefaultPii = config.sendDefaultPii !== false;
    this.eventProcessors = [new DuplicateEventProcessor(this), new CookieProcessor(this)];
    this.logger = require('dw/system/Logger').getLogger('sentry');
}

/**
 * Adds an event processor.
 *
 * @param {Function} EventProcessor - The event processor constructor
 */
SentryOptions.prototype.addEventProcessor = function (EventProcessor) {
    this.eventProcessors.push(new EventProcessor(this));
};

/**
 * Returns the list of event processors.
 *
 * @return {Object[]} - The event processor list
 */
SentryOptions.prototype.getEventProcessors = function () {
    return this.eventProcessors;
};

/**
 * Returns the configured logger.
 *
 * @return {dw.system.Log} - The logger
 */
SentryOptions.prototype.getLogger = function () {
    return this.logger;
};

/**
 * Sets the logger.
 *
 * @param {dw.system.Log|dw.system.Logger} logger - The logger
 */
SentryOptions.prototype.setLogger = function (logger) {
    if (!logger || (typeof logger.debug !== 'function')) {
        return;
    }

    this.logger = logger;
};

module.exports = SentryOptions;
