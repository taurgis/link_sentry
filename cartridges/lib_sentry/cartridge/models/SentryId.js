'use strict';

var createUUID = require('dw/util/UUIDUtils').createUUID;

/**
 * Folds an arbitrary id into 32 hexadecimal characters.
 * Platform UUIDs are 26 alphanumeric characters, so dropping anything outside
 * 0-9a-f would throw away most of the value and pad the rest with zeros.
 *
 * @param {string} value - The platform id
 * @return {string} - 32 lowercase hex characters
 */
function foldToEventId(value) {
    var text = String(value);
    var mixed = [];
    var index;

    for (index = 0; index < 32; index += 1) {
        mixed.push(0);
    }

    var position = 0;

    for (index = 0; index < text.length; index += 1) {
        var hex = text.charCodeAt(index).toString(16);
        var nibble;

        if (hex.length < 2) {
            hex = '0' + hex;
        }

        for (nibble = 0; nibble < hex.length; nibble += 1) {
            mixed[position % 32] = (mixed[position % 32] + parseInt(hex.charAt(nibble), 16)) % 16;
            position += 1;
        }
    }

    var out = '';

    for (index = 0; index < 32; index += 1) {
        out += mixed[index].toString(16);
    }

    return out;
}

/**
 * Builds a 32 character lowercase hexadecimal id.
 * A dashed UUID keeps its hex digits. Any other platform id is folded so
 * characters outside 0-9a-f are not discarded.
 *
 * @return {string} - The generated id
 */
function generateSentryUUID() {
    var raw = String(createUUID());
    var compact = raw.toLowerCase().replace(/-/g, '');

    if (/^[0-9a-f]{32}$/.test(compact)) {
        return compact;
    }

    return foldToEventId(raw);
}

/**
 * Model representing a unique Sentry event id.
 *
 * @param {string|null} uuid - The preferred id, or null to generate one
 * @constructor
 */
function SentryId(uuid) {
    if (uuid && !/^[0-9a-fA-F]{32}$/.test(uuid)) {
        throw new Error('UUID needs to be 32 hexadecimal characters. Was given the value ' + uuid);
    }

    this.uuid = uuid ? uuid.toLowerCase() : generateSentryUUID();
}

/**
 * Returns the SentryId as a string.
 *
 * @return {string} - The Sentry id
 */
SentryId.prototype.toString = function () {
    return this.uuid;
};

module.exports = SentryId;
