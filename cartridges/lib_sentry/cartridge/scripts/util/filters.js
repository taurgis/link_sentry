'use strict';

/**
 * Splits a preference into patterns. Newlines, commas, and pipes are separators.
 *
 * @param {string|string[]|null} value - The preference value
 * @return {string[]} - The patterns
 */
function splitPatterns(value) {
    var parts;
    var patterns = [];
    var index;

    if (value === null || value === undefined || value === '') {
        return patterns;
    }

    if (Object.prototype.toString.call(value) === '[object Array]') {
        parts = value;
    } else {
        parts = String(value).split(/[\n\r,|]+/);
    }

    for (index = 0; index < parts.length; index += 1) {
        var pattern = String(parts[index]).replace(/^\s+|\s+$/g, '');

        if (pattern) {
            patterns.push(pattern);
        }
    }

    return patterns;
}

/**
 * Whether any pattern is contained in the text.
 *
 * @param {string} text - The text
 * @param {string[]} patterns - The patterns
 * @return {boolean} - Whether one pattern matched
 */
function containsPattern(text, patterns) {
    var index;

    if (!text || !patterns || !patterns.length) {
        return false;
    }

    for (index = 0; index < patterns.length; index += 1) {
        if (String(text).indexOf(patterns[index]) !== -1) {
            return true;
        }
    }

    return false;
}

/**
 * Messages Sentry's ignoreErrors option would consider.
 *
 * @param {Object} event - The event
 * @return {string[]} - The messages
 */
function eventMessages(event) {
    var messages = [];
    var values;
    var index;

    if (!event) {
        return messages;
    }

    if (event.message && event.message.formatted) {
        messages.push(String(event.message.formatted));
    }

    values = event.exception && event.exception.values ? event.exception.values : [];

    for (index = 0; index < values.length; index += 1) {
        if (values[index].type) {
            messages.push(String(values[index].type));
        }

        if (values[index].value) {
            messages.push(String(values[index].value));
        }
    }

    return messages;
}

/**
 * URLs and filenames Sentry's denyUrls option would consider, plus the request URL.
 * The browser SDK only checks the last stack frame. The server also checks the
 * request URL and the transaction name, which is where an SFCC script lives.
 *
 * @param {Object} event - The event
 * @return {string[]} - The URLs
 */
function eventUrls(event) {
    var urls = [];
    var values;
    var index;
    var frames;
    var frameIndex;

    if (!event) {
        return urls;
    }

    if (event.request && event.request.url) {
        urls.push(String(event.request.url));
    }

    if (event.transaction) {
        urls.push(String(event.transaction));
    }

    values = event.exception && event.exception.values ? event.exception.values : [];

    for (index = 0; index < values.length; index += 1) {
        frames = values[index].stacktrace && values[index].stacktrace.frames
            ? values[index].stacktrace.frames
            : [];

        for (frameIndex = 0; frameIndex < frames.length; frameIndex += 1) {
            if (frames[frameIndex].filename) {
                urls.push(String(frames[frameIndex].filename));
            }
        }
    }

    return urls;
}

/**
 * Whether ignoreErrors drops this event.
 *
 * @param {Object} event - The event
 * @param {string[]} patterns - The patterns
 * @return {boolean} - Whether the event is ignored
 */
function isIgnored(event, patterns) {
    var messages = eventMessages(event);
    var index;

    for (index = 0; index < messages.length; index += 1) {
        if (containsPattern(messages[index], patterns)) {
            return true;
        }
    }

    return false;
}

/**
 * Whether denyUrls drops this event.
 *
 * @param {Object} event - The event
 * @param {string[]} patterns - The patterns
 * @return {boolean} - Whether the event is denied
 */
function isDenied(event, patterns) {
    var urls = eventUrls(event);
    var index;

    for (index = 0; index < urls.length; index += 1) {
        if (containsPattern(urls[index], patterns)) {
            return true;
        }
    }

    return false;
}

module.exports = {
    splitPatterns: splitPatterns,
    isIgnored: isIgnored,
    isDenied: isDenied
};
