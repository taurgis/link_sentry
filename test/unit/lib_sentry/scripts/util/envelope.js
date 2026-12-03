'use strict';

const expect = require('chai').expect;

require('app-module-path').addPath(process.cwd() + '/cartridges');

const envelope = require('lib_sentry/cartridge/scripts/util/envelope');

describe('Envelope', () => {
    it('Should count UTF-8 bytes rather than UTF-16 code units.', () => {
        expect(envelope.utf8ByteLength('cafe')).to.equal(4);
        expect(envelope.utf8ByteLength('caf\u00e9')).to.equal(5);
    });

    it('Should serialize an event as three newline-delimited records.', () => {
        const event = {
            event_id: 'abcdef0123456789abcdef0123456789',
            message: {
                formatted: 'caf\u00e9'
            }
        };
        const body = envelope.serialize(event, 'https://publickey@o0.ingest.sentry.io/1', {
            name: 'sentry.javascript.sfcc',
            version: '7.0.0'
        });
        const lines = body.split('\n');
        const header = JSON.parse(lines[0]);
        const itemHeader = JSON.parse(lines[1]);
        const payload = JSON.parse(lines[2]);

        expect(lines).to.have.length(4);
        expect(lines[3]).to.equal('');
        expect(header.event_id).to.equal(event.event_id);
        expect(header.dsn).to.equal('https://publickey@o0.ingest.sentry.io/1');
        expect(header.sdk).to.deep.equal({
            name: 'sentry.javascript.sfcc',
            version: '7.0.0'
        });
        expect(header.sent_at).to.match(/^\d{4}-\d{2}-\d{2}T/);
        expect(itemHeader.type).to.equal('event');
        expect(itemHeader.content_type).to.equal('application/json');
        expect(itemHeader.length).to.equal(envelope.utf8ByteLength(lines[2]));
        expect(payload).to.deep.equal(event);
    });

    it('Should append a session item after the event.', () => {
        const event = {
            event_id: 'abcdef0123456789abcdef0123456789',
            message: { formatted: 'Hello' }
        };
        const body = envelope.serialize(event, 'https://publickey@o0.ingest.sentry.io/1', {
            name: 'sentry.javascript.sfcc',
            version: '7.0.0'
        }, [{
            type: 'session',
            payload: { status: 'crashed', errors: 1 }
        }]);
        const lines = body.split('\n');

        expect(JSON.parse(lines[1]).type).to.equal('event');
        expect(JSON.parse(lines[3]).type).to.equal('session');
        expect(JSON.parse(lines[4]).status).to.equal('crashed');
    });

    it('Should serialize a log envelope with item_count.', () => {
        const body = envelope.serializeEnvelope(
            'abcdef0123456789abcdef0123456789',
            'https://publickey@o0.ingest.sentry.io/1',
            { name: 'sentry.javascript.sfcc', version: '7.0.0' },
            [{
                type: 'log',
                payload: { items: [{ body: 'Hello' }] },
                headers: {
                    content_type: 'application/vnd.sentry.items.log+json',
                    item_count: 1
                }
            }]
        );
        const itemHeader = JSON.parse(body.split('\n')[1]);

        expect(itemHeader.type).to.equal('log');
        expect(itemHeader.item_count).to.equal(1);
        expect(itemHeader.content_type).to.equal('application/vnd.sentry.items.log+json');
    });
});
