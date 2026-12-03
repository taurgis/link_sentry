'use strict';

const expect = require('chai').expect;
const proxyQuire = require('proxyquire').noCallThru();
const sinon = require('sinon');

require('app-module-path').addPath(process.cwd() + '/cartridges');

const createServiceStub = sinon.stub();
const logger = {
    debug: sinon.stub(),
    error: sinon.stub()
};

const sentryService = proxyQuire('lib_sentry/cartridge/scripts/services/sentryService', {
    '*/cartridge/config/sentry': {
        'sentry-client': {
            name: 'sentry.javascript.sfcc',
            version: '7.0.0'
        }
    },
    'dw/svc/LocalServiceRegistry': {
        createService: createServiceStub
    },
    'dw/system/Logger': {
        getLogger: () => logger
    },
    '*/cartridge/scripts/util/dsn': require('lib_sentry/cartridge/scripts/util/dsn'),
    '*/cartridge/scripts/util/envelope': require('lib_sentry/cartridge/scripts/util/envelope'),
    '*/cartridge/models/SentryId': proxyQuire('lib_sentry/cartridge/models/SentryId', {
        'dw/util/UUIDUtils': {
            createUUID: () => 'abcdef0123456789abcdef0123456789'
        }
    })
});

/**
 * A stand-in for the service object passed to createRequest.
 *
 * @return {Object} - The fake service
 */
function fakeService() {
    return {
        headers: {},
        url: null,
        method: null,
        addHeader(name, value) {
            this.headers[name] = value;
        },
        setRequestMethod(method) {
            this.method = method;
        },
        setURL(url) {
            this.url = url;
        }
    };
}

describe('Sentry Service', () => {
    const dsn = 'https://publickey@o0.ingest.us.sentry.io/42';
    const event = {
        event_id: 'abcdef0123456789abcdef0123456789',
        message: {
            formatted: 'Hello'
        }
    };

    beforeEach(() => {
        createServiceStub.reset();
        createServiceStub.callsFake((serviceId, config) => config);
        logger.debug.reset();
    });

    it('should create the service to be called.', () => {
        sentryService.sentryEvent(event, dsn);

        expect(createServiceStub.calledOnce).to.be.true;
        expect(createServiceStub.calledWith('Sentry')).to.be.true;
    });

    it('should post an envelope to the envelope endpoint.', () => {
        const callbacks = sentryService.sentryEvent(event, dsn);
        const svc = fakeService();
        const body = callbacks.createRequest(svc);
        const lines = body.split('\n');

        expect(svc.method).to.equal('POST');
        expect(svc.url).to.equal('https://o0.ingest.us.sentry.io/api/42/envelope/');
        expect(svc.url).to.not.contain('/store/');
        expect(svc.url).to.not.contain('publickey');
        expect(svc.headers['Content-Type']).to.equal('application/x-sentry-envelope');
        expect(svc.headers['X-Sentry-Auth']).to.equal(
            'Sentry sentry_version=7, sentry_client=sentry.javascript.sfcc/7.0.0, sentry_key=publickey'
        );
        expect(JSON.parse(lines[1]).type).to.equal('event');
        expect(JSON.parse(lines[2]).event_id).to.equal(event.event_id);
    });

    it('should use the client event id when the envelope response has none.', () => {
        const callbacks = sentryService.sentryEvent(event, dsn);
        const id = callbacks.parseResponse(null, {
            statusCode: 200,
            text: '{}'
        });

        expect(id.toString()).to.equal(event.event_id);
    });

    it('should reject a response that is not a success.', () => {
        const callbacks = sentryService.sentryEvent(event, dsn);

        expect(() => callbacks.parseResponse(null, {
            statusCode: 429,
            text: ''
        })).to.throw('Sentry responded with status 429');
    });

    it('should post a prepared envelope without rewriting it.', () => {
        const callbacks = sentryService.postRaw(dsn, 'header\n', event.event_id);
        const svc = fakeService();
        const body = callbacks.createRequest(svc);

        expect(body).to.equal('header\n');
        expect(svc.url).to.equal('https://o0.ingest.us.sentry.io/api/42/envelope/');
        expect(svc.headers['X-Sentry-Auth']).to.contain('sentry_key=publickey');
    });

    it('should filter the public key out of service logs.', () => {
        const filtered = sentryService.filterLogMessage(
            'POST https://publickey@o0.ingest.sentry.io/api/1/envelope/ sentry_key=publickey'
        );

        expect(filtered).to.not.contain('publickey');
        expect(filtered).to.contain('[Filtered]');
    });
});
