'use strict';

var scope = require('./util/scope');

/**
 * Generates one event or session id.
 *
 * @return {string} - 32 hexadecimal characters
 */
function newId() {
    var SentryId = require('*/cartridge/models/SentryId');

    return new SentryId(null).toString();
}

var SEVERITY = {
    trace: 1,
    debug: 5,
    info: 9,
    warn: 13,
    error: 17,
    fatal: 21
};

/**
 * Seconds since the Unix epoch, with a fractional part.
 *
 * @return {number} - The timestamp
 */
function nowSeconds() {
    return Date.now() / 1000;
}

/**
 * Random lowercase hex. A trace id is 16 bytes and a span id is 8.
 *
 * @param {number} byteCount - The number of bytes
 * @return {string} - The hex string
 */
function randomHex(byteCount) {
    var hex = '';
    var index;

    for (index = 0; index < byteCount; index += 1) {
        var pair = Math.floor(Math.random() * 256).toString(16);

        hex += pair.length === 1 ? '0' + pair : pair;
    }

    return hex;
}

/**
 * Whether this transaction is inside the traces sample rate.
 * Zero and an empty rate send nothing. Error sampling is a separate preference.
 *
 * @param {number} rate - The traces sample rate
 * @return {boolean} - Whether to send the transaction
 */
function sampled(rate) {
    var value = Number(rate);

    if (!value || Number.isNaN(value) || value <= 0) {
        return false;
    }

    if (value >= 1) {
        return true;
    }

    return Math.random() < value;
}

/**
 * Reads the environment preference. An empty preference leaves the caller to decide.
 *
 * @return {string|null} - The environment
 */
function readEnvironment() {
    try {
        var helper = require('*/cartridge/scripts/helpers/sentryHelper');

        if (typeof helper.getEnvironment === 'function') {
            return helper.getEnvironment();
        }
    } catch (e) {
        return null;
    }

    return null;
}

/**
 * Whether release-health sessions are enabled.
 *
 * @return {boolean} - Whether to send sessions
 */
function releaseHealthEnabled() {
    try {
        var helper = require('*/cartridge/scripts/helpers/sentryHelper');

        return typeof helper.getReleaseHealthEnabled === 'function' && !!helper.getReleaseHealthEnabled();
    } catch (e) {
        return false;
    }
}

/**
 * Posts one non-event envelope.
 *
 * @param {string} eventId - The envelope event id
 * @param {Object} sentryOptions - The SDK options
 * @param {Object[]} items - The envelope items
 * @return {SentryId|null} - The id Sentry accepted
 */
function sendItems(eventId, sentryOptions, items) {
    var helper = require('*/cartridge/scripts/helpers/sentryHelper');
    var dsn = sentryOptions && sentryOptions.dsn ? sentryOptions.dsn : helper.getDSN();

    if (!dsn || typeof helper.sendEnvelope !== 'function') {
        return null;
    }

    return helper.sendEnvelope(eventId, dsn, items);
}

/**
 * A span that was not sampled. finish() does not call Sentry.
 *
 * @constructor
 */
function NoopSpan() {
    this.noop = true;
}

/**
 * Returns another span that will not be sent.
 *
 * @return {NoopSpan} - The child
 */
NoopSpan.prototype.startChild = function () {
    return new NoopSpan();
};

/**
 * Does not send anything.
 *
 * @return {null} - Nothing was sent
 */
NoopSpan.prototype.finish = function () {
    return null;
};

/**
 * One span in a transaction. The root span is the transaction.
 *
 * @param {Object} options - The span options
 * @constructor
 */
function Span(options) {
    this.noop = false;
    this.traceId = options.traceId;
    this.spanId = options.spanId;
    this.parentSpanId = options.parentSpanId || null;
    this.op = options.op || 'default';
    this.description = options.description || options.name || this.op;
    this.name = options.name || this.description;
    this.startTimestamp = nowSeconds();
    this.timestamp = null;
    this.status = 'ok';
    this.children = [];
    this.root = !options.parentSpanId;
    this.sentryOptions = options.sentryOptions || null;
}

/**
 * Opens a child span.
 *
 * @param {Object} options - op, description, and name
 * @return {Span} - The child
 */
Span.prototype.startChild = function (options) {
    var child = new Span({
        traceId: this.traceId,
        spanId: randomHex(8),
        parentSpanId: this.spanId,
        op: options && options.op,
        description: options && (options.description || options.name),
        name: options && options.name,
        sentryOptions: this.sentryOptions
    });

    this.children.push(child);

    return child;
};

/**
 * Flattens finished child spans. A child that was not finished ends now.
 *
 * @param {Span} span - The parent
 * @param {Object[]} into - The collected spans
 */
function collectSpans(span, into) {
    var index;

    for (index = 0; index < span.children.length; index += 1) {
        var child = span.children[index];

        if (!child.timestamp) {
            child.timestamp = nowSeconds();
        }

        into.push({
            start_timestamp: child.startTimestamp,
            timestamp: child.timestamp,
            op: child.op,
            description: child.description,
            trace_id: child.traceId,
            span_id: child.spanId,
            parent_span_id: child.parentSpanId,
            status: child.status
        });
        collectSpans(child, into);
    }
}

/**
 * Builds the transaction payload for a finished root span.
 *
 * @param {Span} span - The root span
 * @return {Object} - The transaction event
 */
function buildTransaction(span) {
    var spans = [];
    var environment = readEnvironment();
    var event = {
        event_id: newId(),
        type: 'transaction',
        transaction: span.name,
        transaction_info: {
            source: 'custom'
        },
        platform: 'javascript',
        start_timestamp: span.startTimestamp,
        timestamp: span.timestamp,
        contexts: {
            trace: {
                op: span.op,
                description: span.description,
                trace_id: span.traceId,
                span_id: span.spanId,
                status: span.status
            }
        }
    };

    if (span.sentryOptions && span.sentryOptions.release) {
        event.release = span.sentryOptions.release;
    }

    if (environment) {
        event.environment = environment;
    }

    collectSpans(span, spans);
    event.spans = spans;
    scope.applyScope(event);

    return event;
}

/**
 * Sends a finished root span. Child spans only record themselves.
 *
 * @param {Span} span - The span
 * @return {SentryId|null} - The event id
 */
function finishSpan(span) {
    var current = span;
    var event;

    if (current.timestamp) {
        return null;
    }

    current.timestamp = nowSeconds();

    if (!current.root) {
        return null;
    }

    if (scope.getActiveTrace() === current) {
        scope.clearActiveTrace();
    }

    event = buildTransaction(current);

    return sendItems(event.event_id, current.sentryOptions, [{
        type: 'transaction',
        payload: event
    }]);
}

/**
 * Finishes the span and sends it when it is the root.
 *
 * @param {string} [status] - The span status
 * @return {SentryId|null} - The event id
 */
Span.prototype.finish = function (status) {
    if (status) {
        this.status = status;
    }

    return finishSpan(this);
};

/**
 * Starts a transaction, or a child span when one is already open.
 * A traces sample rate of 0 returns a span that does not send.
 *
 * @param {Object} options - name and op
 * @param {Object} sentryOptions - The SDK options
 * @return {Span|NoopSpan} - The span
 */
function startTransaction(options, sentryOptions) {
    var active = scope.getActiveTrace();
    var span;

    if (active && typeof active.startChild === 'function' && !active.noop) {
        return active.startChild(options || {});
    }

    if (!sampled(sentryOptions && sentryOptions.tracesSampleRate)) {
        return new NoopSpan();
    }

    span = new Span({
        traceId: randomHex(16),
        spanId: randomHex(8),
        op: options && options.op ? options.op : 'sfcc.controller',
        name: options && options.name ? options.name : 'sfcc',
        description: options && (options.description || options.name),
        sentryOptions: sentryOptions
    });
    scope.setActiveTrace(span);

    return span;
}

/**
 * Runs a synchronous callback inside a transaction or a child span.
 *
 * @param {string} name - The span name
 * @param {string} op - The span operation
 * @param {Function} callback - The work to measure
 * @param {Object} sentryOptions - The SDK options
 * @return {*} - The callback result
 */
function trace(name, op, callback, sentryOptions) {
    var span = startTransaction({
        name: name,
        op: op,
        description: name
    }, sentryOptions);

    try {
        return callback(span);
    } catch (error) {
        span.finish('internal_error');
        throw error;
    } finally {
        if (!span.timestamp && !span.noop) {
            span.finish('ok');
        }
    }
}

/**
 * One Sentry log entry.
 *
 * @param {string} message - The log body
 * @param {string} level - The log level
 * @param {Object} sentryOptions - The SDK options
 * @return {Object} - The log item
 */
function buildLog(message, level, sentryOptions) {
    var chosen = SEVERITY[level] ? level : 'info';
    var active = scope.getActiveTrace();
    var environment = readEnvironment();
    var sentryConfig = require('*/cartridge/config/sentry');
    var attributes = {
        'sentry.sdk.name': {
            value: sentryConfig['sentry-client'].name,
            type: 'string'
        },
        'sentry.sdk.version': {
            value: sentryConfig['sentry-client'].version,
            type: 'string'
        }
    };
    var item = {
        timestamp: nowSeconds(),
        trace_id: active && active.traceId ? active.traceId : randomHex(16),
        level: chosen,
        body: String(message),
        severity_number: SEVERITY[chosen],
        attributes: attributes
    };

    if (sentryOptions && sentryOptions.release) {
        attributes['sentry.release'] = {
            value: String(sentryOptions.release),
            type: 'string'
        };
    }

    if (environment) {
        attributes['sentry.environment'] = {
            value: String(environment),
            type: 'string'
        };
    }

    if (active && active.spanId && !active.noop) {
        item.span_id = active.spanId;
    }

    return item;
}

/**
 * Sends one log envelope.
 *
 * @param {string} message - The log body
 * @param {string} level - The log level
 * @param {Object} sentryOptions - The SDK options
 * @return {SentryId|null} - The envelope id
 */
function captureLog(message, level, sentryOptions) {
    var item = buildLog(message, level, sentryOptions);
    var eventId = newId();

    return sendItems(eventId, sentryOptions, [{
        type: 'log',
        payload: {
            version: 2,
            items: [item]
        },
        headers: {
            content_type: 'application/vnd.sentry.items.log+json',
            item_count: 1
        }
    }]);
}

/**
 * Builds a session update. Release health uses one session per call.
 *
 * @param {string} status - exited or crashed
 * @param {Object} sentryOptions - The SDK options
 * @return {Object} - The session envelope item
 */
function buildSession(status, sentryOptions) {
    var now = new Date().toISOString();
    var environment = readEnvironment();
    var attrs = {
        release: sentryOptions && sentryOptions.release ? String(sentryOptions.release) : 'link_sentry'
    };

    if (environment) {
        attrs.environment = String(environment);
    }

    return {
        type: 'session',
        payload: {
            sid: newId(),
            init: true,
            started: now,
            timestamp: now,
            status: status || 'exited',
            errors: status === 'crashed' ? 1 : 0,
            attrs: attrs
        }
    };
}

/**
 * Sends a healthy session. Does nothing when release health is off.
 *
 * @param {Object} sentryOptions - The SDK options
 * @return {SentryId|null} - The envelope id
 */
function recordSession(sentryOptions) {
    var eventId;

    if (!releaseHealthEnabled()) {
        return null;
    }

    eventId = newId();

    return sendItems(eventId, sentryOptions, [buildSession('exited', sentryOptions)]);
}

module.exports = {
    startTransaction: startTransaction,
    trace: trace,
    captureLog: captureLog,
    buildLog: buildLog,
    buildSession: buildSession,
    buildTransaction: buildTransaction,
    releaseHealthEnabled: releaseHealthEnabled,
    recordSession: recordSession,
    sampled: sampled
};
