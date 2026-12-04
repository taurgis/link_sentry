'use strict';

var RESTResponseMgr = require('dw/system/RESTResponseMgr');
var Sentry = require('*/cartridge/scripts/Sentry');
var safeRequestContext = require('*/cartridge/scripts/util/requestContext').safeRequestContext;

var API_NAME = 'sentry-demo';
var NOTE_LIMIT = 120;

/**
 * Reads an optional custom query parameter.
 *
 * @param {string} name - The parameter name
 * @return {string} - The value, or an empty string
 */
function queryValue(name) {
    var parameters = request.getHttpParameterMap();
    var parameter = parameters ? parameters.get(name) : null;
    var value = parameter && typeof parameter.getStringValue === 'function'
        ? parameter.getStringValue()
        : '';

    return value ? String(value) : '';
}

/**
 * Keeps a caller note short. The value is whatever the client sent, so it is not a tag.
 *
 * @param {string} note - The raw note
 * @return {string} - At most 120 characters
 */
function boundedNote(note) {
    if (!note || note.length <= NOTE_LIMIT) {
        return note;
    }

    return note.substring(0, NOTE_LIMIT);
}

/**
 * Reads the id returned by captureMessage or captureException.
 *
 * @param {Object|null} sentryId - The id object
 * @return {string|null} - The 32 character id, or null when nothing was sent
 */
function eventIdOf(sentryId) {
    if (!sentryId) {
        return null;
    }

    if (sentryId.uuid) {
        return String(sentryId.uuid);
    }

    return String(sentryId);
}

/**
 * Tags the current scope for one custom operation and attaches the safe request facts.
 *
 * @param {string} operationId - The operationId from the contract
 */
function tagOperation(operationId) {
    Sentry.setTag('scapi.api', API_NAME);
    Sentry.setTag('scapi.operation', operationId);
    Sentry.setExtra('request', safeRequestContext());
}

/**
 * Captures an info message and answers 200 with the event id.
 * Query c_note is stored as an extra when the caller sends one.
 */
function captureDemoMessage() {
    var note = boundedNote(queryValue('c_note'));
    var sentryId = Sentry.withScope(function () {
        tagOperation('captureDemoMessage');

        if (note) {
            Sentry.setExtra('note', note);
        }

        return Sentry.captureMessage('Custom API sentry-demo message', 'info');
    });

    RESTResponseMgr.createSuccess({
        captured: true,
        level: 'info',
        eventId: eventIdOf(sentryId)
    }).render();
}

/**
 * Throws a demo error, captures it, and answers with an RFC 9457 problem document.
 * The exception is handled here so the custom API circuit breaker does not see a thrown error.
 */
function captureDemoFailure() {
    try {
        throw new Error('Sentry demo custom API failed');
    } catch (e) {
        Sentry.withScope(function () {
            tagOperation('captureDemoFailure');
            Sentry.captureException(e);
        });

        RESTResponseMgr.createError(
            500,
            'sentry-demo-failure',
            'Sentry demo failure',
            'The demo endpoint caught an exception and reported it to Sentry.'
        ).render();
    }
}

exports.captureDemoMessage = captureDemoMessage;
exports.captureDemoMessage.public = true;
exports.captureDemoFailure = captureDemoFailure;
exports.captureDemoFailure.public = true;
