'use strict';

const expect = require('chai').expect;
const proxyquire = require('proxyquire').noCallThru();

require('app-module-path').addPath(process.cwd() + '/cartridges');

describe('Telemetry', () => {
    const sent = [];
    let telemetry;

    function SentryId() {
        this.uuid = 'abcdef0123456789abcdef0123456789';
    }

    SentryId.prototype.toString = function () {
        return this.uuid;
    };

    /**
     * The scope module used by the proxyquired telemetry.
     * @return {Object} - The scope module
     */
    function telemetryModuleScope() {
        return require('lib_sentry/cartridge/scripts/util/scope');
    }

    beforeEach(() => {
        sent.length = 0;
        telemetry = proxyquire('lib_sentry/cartridge/scripts/telemetry', {
            '*/cartridge/models/SentryId': SentryId,
            '*/cartridge/config/sentry': {
                'sentry-client': {
                    name: 'sentry.javascript.sfcc',
                    version: '7.0.0'
                }
            },
            '*/cartridge/scripts/helpers/sentryHelper': {
                getDSN: () => 'https://public@o0.ingest.sentry.io/1',
                getEnvironment: () => 'kite-e2e',
                getReleaseHealthEnabled: () => true,
                sendEnvelope: (id, dsn, items) => {
                    sent.push({ id: id, dsn: dsn, items: items });

                    return { toString: () => id };
                }
            }
        });
        telemetryModuleScope().clearScope();
    });

    const options = {
        dsn: 'https://public@o0.ingest.sentry.io/1',
        release: 'link_sentry@7.0.0',
        tracesSampleRate: 1
    };

    it('Should not send a transaction when the traces sample rate is 0.', () => {
        const span = telemetry.startTransaction({ name: 'Checkout' }, { tracesSampleRate: 0 });

        expect(span.finish()).to.equal(null);
        expect(sent).to.have.length(0);
    });

    it('Should send a transaction with a child span.', () => {
        const span = telemetry.startTransaction({
            name: 'Checkout-Begin',
            op: 'sfcc.controller'
        }, options);

        span.startChild({ op: 'sfcc.service', description: 'PaymentAuthorize' }).finish('ok');
        span.finish('ok');

        expect(sent).to.have.length(1);
        const payload = sent[0].items[0].payload;

        expect(sent[0].items[0].type).to.equal('transaction');
        expect(payload.type).to.equal('transaction');
        expect(payload.transaction).to.equal('Checkout-Begin');
        expect(payload.contexts.trace.op).to.equal('sfcc.controller');
        expect(payload.contexts.trace.trace_id).to.have.length(32);
        expect(payload.contexts.trace.span_id).to.have.length(16);
        expect(payload.spans).to.have.length(1);
        expect(payload.spans[0].op).to.equal('sfcc.service');
        expect(payload.spans[0].description).to.equal('PaymentAuthorize');
        expect(payload.spans[0].parent_span_id).to.equal(payload.contexts.trace.span_id);
        expect(payload.environment).to.equal('kite-e2e');
        expect(payload.release).to.equal('link_sentry@7.0.0');
    });

    it('Should turn a nested transaction into a child span.', () => {
        telemetry.trace('Outer', 'sfcc.controller', (outer) => {
            telemetry.trace('Inner', 'sfcc.service', () => 'done', options);

            expect(outer.children).to.have.length(1);
            expect(outer.children[0].op).to.equal('sfcc.service');
        }, options);

        expect(sent).to.have.length(1);
        expect(sent[0].items[0].payload.spans).to.have.length(1);
    });

    it('Should send a log with severity and attributes.', () => {
        telemetry.captureLog('hello log', 'warn', options);

        const item = sent[0].items[0];

        expect(item.type).to.equal('log');
        expect(item.headers.item_count).to.equal(1);
        expect(item.headers.content_type).to.equal('application/vnd.sentry.items.log+json');
        expect(item.payload.items[0].level).to.equal('warn');
        expect(item.payload.items[0].severity_number).to.equal(13);
        expect(item.payload.items[0].body).to.equal('hello log');
        expect(item.payload.items[0].trace_id).to.have.length(32);
        expect(item.payload.items[0].attributes['sentry.environment'].value).to.equal('kite-e2e');
        expect(item.payload.items[0].attributes['sentry.release'].value).to.equal('link_sentry@7.0.0');
    });

    it('Should build a crashed session and send a healthy one.', () => {
        const session = telemetry.buildSession('crashed', options);

        expect(session.type).to.equal('session');
        expect(session.payload.status).to.equal('crashed');
        expect(session.payload.errors).to.equal(1);
        expect(session.payload.attrs.release).to.equal('link_sentry@7.0.0');
        expect(session.payload.attrs.environment).to.equal('kite-e2e');
        expect(session.payload.sid).to.have.length(32);

        telemetry.recordSession(options);

        expect(sent[0].items[0].type).to.equal('session');
        expect(sent[0].items[0].payload.status).to.equal('exited');
    });
});
