'use strict';

/**
 * UTF-8 byte length of a string. The envelope item length is a byte count.
 * encodeURIComponent encodes each non-ASCII byte as %XX.
 *
 * @param {string} value - The string to measure
 * @return {number} - The number of UTF-8 bytes
 */
function utf8ByteLength(value) {
    var encoded = encodeURIComponent(value);
    var length = 0;
    var index = 0;

    while (index < encoded.length) {
        length += 1;
        index += encoded.charAt(index) === '%' ? 3 : 1;
    }

    return length;
}

/**
 * Serializes one event item into an envelope.
 * Each record is a single line, and the envelope ends with a newline.
 *
 * @param {Object} event - The event payload
 * @param {string} dsn - The full DSN, used so the envelope can authenticate itself
 * @param {{name: string, version: string}} sdk - SDK name and version
 * @return {string} - The envelope body
 */
function serialize(event, dsn, sdk) {
    var payload = JSON.stringify(event);
    var header = {
        event_id: event.event_id,
        sent_at: new Date().toISOString(),
        sdk: {
            name: sdk.name,
            version: sdk.version
        },
        dsn: dsn
    };
    var itemHeader = {
        type: 'event',
        content_type: 'application/json',
        length: utf8ByteLength(payload)
    };

    return JSON.stringify(header) + '\n'
        + JSON.stringify(itemHeader) + '\n'
        + payload + '\n';
}

module.exports = {
    utf8ByteLength: utf8ByteLength,
    serialize: serialize
};
