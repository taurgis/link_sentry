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
 * Serializes one envelope item, including its trailing newline.
 *
 * @param {string} type - The item type
 * @param {Object} payload - The item payload
 * @param {Object} [headers] - Extra item headers, such as content_type and item_count
 * @return {string} - The item records
 */
function itemRecord(type, payload, headers) {
    var json = JSON.stringify(payload);
    var itemHeader = {
        type: type,
        content_type: headers && headers.content_type ? headers.content_type : 'application/json',
        length: utf8ByteLength(json)
    };

    if (headers && headers.item_count !== undefined && headers.item_count !== null) {
        itemHeader.item_count = headers.item_count;
    }

    return JSON.stringify(itemHeader) + '\n' + json + '\n';
}

/**
 * Serializes the envelope header line.
 *
 * @param {string} eventId - The envelope event id
 * @param {string} dsn - The full DSN
 * @param {{name: string, version: string}} sdk - SDK name and version
 * @return {string} - The header line, including its newline
 */
function headerRecord(eventId, dsn, sdk) {
    return JSON.stringify({
        event_id: eventId,
        sent_at: new Date().toISOString(),
        sdk: {
            name: sdk.name,
            version: sdk.version
        },
        dsn: dsn
    }) + '\n';
}

/**
 * Serializes one event item into an envelope.
 * Each record is a single line, and the envelope ends with a newline.
 * Optional items, such as a session update, follow the event. An event and a
 * transaction are never placed in the same envelope.
 *
 * @param {Object} event - The event payload
 * @param {string} dsn - The full DSN, used so the envelope can authenticate itself
 * @param {{name: string, version: string}} sdk - SDK name and version
 * @param {Object[]} [extraItems] - Further items, each { type, payload, headers }
 * @return {string} - The envelope body
 */
function serialize(event, dsn, sdk, extraItems) {
    var body = headerRecord(event.event_id, dsn, sdk) + itemRecord('event', event);
    var index;

    if (extraItems) {
        for (index = 0; index < extraItems.length; index += 1) {
            body += itemRecord(extraItems[index].type, extraItems[index].payload, extraItems[index].headers);
        }
    }

    return body;
}

/**
 * Serializes an envelope that is not an error event.
 * Transactions, logs, and sessions each use their own envelope.
 *
 * @param {string} eventId - The envelope event id
 * @param {string} dsn - The full DSN
 * @param {{name: string, version: string}} sdk - SDK name and version
 * @param {Object[]} items - Items, each { type, payload, headers }
 * @return {string} - The envelope body
 */
function serializeEnvelope(eventId, dsn, sdk, items) {
    var body = headerRecord(eventId, dsn, sdk);
    var index;

    for (index = 0; index < items.length; index += 1) {
        body += itemRecord(items[index].type, items[index].payload, items[index].headers);
    }

    return body;
}

module.exports = {
    utf8ByteLength: utf8ByteLength,
    serialize: serialize,
    serializeEnvelope: serializeEnvelope
};
