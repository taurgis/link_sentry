'use strict';

/**
 * Builds one Sentry stack frame. Frames list the oldest call first.
 *
 * @param {string|null} fnName - The function name
 * @param {string} filename - The script path
 * @param {string} lineno - The line number
 * @param {string|undefined} colno - The column number
 * @return {Object} - The frame
 */
function buildFrame(fnName, filename, lineno, colno) {
    var frame = {
        filename: filename,
        function: fnName || '?',
        lineno: Number(lineno),
        in_app: filename.indexOf('cartridge/') !== -1
    };

    if (colno) {
        frame.colno = Number(colno);
    }

    return frame;
}

/**
 * Parses one V8 or Rhino stack line.
 *
 * @param {string} line - A single stack line
 * @return {Object|null} - The frame, or null when the line is not a frame
 */
function parseStackLine(line) {
    var trimmed = line.replace(/^\s+/, '');
    var v8 = trimmed.match(/^at\s+(?:async\s+)?(?:(.+?)\s+\()?([^()]+?):(\d+)(?::(\d+))?\)?$/);

    if (v8) {
        return buildFrame(v8[1], v8[2], v8[3], v8[4]);
    }

    // Rhino on SFCC Kite prints "at file:line (function)".
    var rhinoAt = trimmed.match(/^at\s+(.+?):(\d+)(?::(\d+))?\s+\(([^)]+)\)$/);

    if (rhinoAt) {
        return buildFrame(rhinoAt[4], rhinoAt[1], rhinoAt[2], rhinoAt[3]);
    }

    var rhino = trimmed.match(/^([^@\s]+)@(.+?):(\d+)(?::(\d+))?$/);

    if (rhino) {
        return buildFrame(rhino[1], rhino[2], rhino[3], rhino[4]);
    }

    return null;
}

/**
 * Parses an Error stack into Sentry frames, oldest call first.
 *
 * @param {string} stack - The error stack
 * @return {Object[]} - The frames
 */
function parseStack(stack) {
    if (!stack) {
        return [];
    }

    var lines = String(stack).split('\n');
    var frames = [];
    var index;

    for (index = 0; index < lines.length; index += 1) {
        var frame = parseStackLine(lines[index]);

        if (frame) {
            frames.push(frame);
        }
    }

    frames.reverse();

    return frames;
}

module.exports = {
    parseStack: parseStack
};
