'use strict';

const expect = require('chai').expect;
const proxyQuire = require('proxyquire').noCallThru();
const sinon = require('sinon');

require('app-module-path').addPath(process.cwd() + '/cartridges');

const breadcrumbsStub = sinon.stub();
const userStub = sinon.stub();
const requestStub = sinon.stub();

const SentryEvent = proxyQuire('lib_sentry/cartridge/models/SentryEvent', {
    'dw/system/System': {
        getInstanceType: () => 0
    },
    '*/cartridge/models/SentryId': proxyQuire('lib_sentry/cartridge/models/SentryId', {
        'dw/util/UUIDUtils': {
            createUUID: () => '0123456789abcdef0123456789abcdef'
        }
    }),
    '*/cartridge/models/SentryUser': userStub,
    '*/cartridge/models/SentryRequest': requestStub,
    '*/cartridge/models/SentryBreadcrumb': breadcrumbsStub,
    '*/cartridge/config/sentry': {
        'code-version': '7.0.0',
        'sentry-client': {
            name: 'sentry.javascript.sfcc',
            version: '7.0.0'
        }
    },
    '*/cartridge/scripts/util/stacktrace': proxyQuire('lib_sentry/cartridge/scripts/util/stacktrace', {})
});

describe('Model - Sentry Event', () => {
    before(() => {
        global.request = {
            httpPath: 'httpPath',
            httpHost: 'httpHost',
            httpMethod: 'POST',
            httpQueryString: 'test=value',
            httpRemoteAddress: '127.0.0°.1',
            httpHeaders: { },
            httpURL: 'httpURL',
            httpCookies: [{
                name: 'cookie1',
                value: 'value1'
            }, {
                name: 'cookie2',
                value: 'value2'
            }],
            session: {
                customer: {}
            }
        };

        global.request.httpCookies.cookieCount = 2;
    });

    beforeEach(() => {
        breadcrumbsStub.reset();
        userStub.reset();
        requestStub.reset();
    });

    it('Should create an empty object if no parameter is passed', () => {
        const result = new SentryEvent();

        expect(result).to.be.empty;
    });

    it('Should create an empty object if no message is passed', () => {
        const result = new SentryEvent({
            release: 'project@version1'
        });

        expect(result).to.be.empty;
    });

    it('Should create an empty object if no release is passed', () => {
        const result = new SentryEvent({
            message: 'My message'
        });

        expect(result).to.be.empty;
    });

    it('Should contain an automatic generated UUID', () => {
        const result = new SentryEvent({
            error: new Error('My message'),
            release: 'project@version1'
        });

        expect(result.event_id).to.equal('0123456789abcdef0123456789abcdef');
    });

    it('Should contain an automatic generated timestamp representing the time now', () => {
        const result = new SentryEvent({
            error: new Error('My message'),
            release: 'project@version1'
        });

        expect(result.timestamp).to.be.within(
            Math.round(Date.now() / 1000) - 1,
            Math.round(Date.now() / 1000) + 1
        );
    });

    it('Should contain the platform with the value "javascript"', () => {
        const result = new SentryEvent({
            error: new Error('My message'),
            release: 'project@version1'
        });

        expect(result.platform).to.equal('javascript');
    });

    it('Should contain the current request URL on which the exception is created', () => {
        const result = new SentryEvent({
            error: new Error('My message'),
            release: 'project@version1'
        });

        expect(result.transaction).to.equal(request.httpPath);
    });

    it('Should contain the current request host on which the exception is created', () => {
        const result = new SentryEvent({
            error: new Error('My message'),
            release: 'project@version1'
        });

        expect(result.server_name).to.equal(request.httpHost);
    });

    it('Should contain the release version based on the Sentry config file', () => {
        const projectId = 'project@version1';
        const result = new SentryEvent({
            error: new Error('My message'),
            release: projectId
        });

        expect(result.release).to.equal(projectId);
    });

    it('Should contain the current environment', () => {
        const result = new SentryEvent({
            error: new Error('My message'),
            release: 'project@version1'
        });

        expect(result.environment).to.equal('development');
    });

    it('Should mark the error as fatal if no level is passed', () => {
        const result = new SentryEvent({
            error: new Error('My message'),
            release: 'project@version1'
        });

        expect(result.level).to.equal(SentryEvent.LEVEL_FATAL);
    });

    it('Should set the correct error level', () => {
        const result = new SentryEvent({
            error: new Error('My message'),
            release: 'project@version1',
            level: SentryEvent.LEVEL_INFO
        });

        expect(result.level).to.equal(SentryEvent.LEVEL_INFO);
    });

    it('Should set the exception based on the passed parameters', () => {
        const error = new Error('My message');
        error.stack = 'Error: My message\n    at fail (cartridge/scripts/foo.js:10:4)\n    at wrap (cartridge/scripts/bar.js:2:1)';
        const result = new SentryEvent({
            error: error,
            release: 'project@version1',
            type: SentryEvent.ERROR_TYPE_UNKNOWN,
            eventType: SentryEvent.TYPE_EXCEPTION
        });

        expect(result.exception).to.deep.equal({
            values: [{
                type: 'Error',
                value: 'My message',
                stacktrace: {
                    frames: [{
                        filename: 'cartridge/scripts/bar.js',
                        function: 'wrap',
                        lineno: 2,
                        colno: 1,
                        in_app: true
                    }, {
                        filename: 'cartridge/scripts/foo.js',
                        function: 'fail',
                        lineno: 10,
                        colno: 4,
                        in_app: true
                    }]
                },
                mechanism: {
                    type: 'generic',
                    handled: true
                }
            }]
        });
    });

    it('Should set a formatted message without requiring an error', () => {
        const result = new SentryEvent({
            message: 'Hello',
            release: 'project@version1',
            eventType: SentryEvent.TYPE_MESSAGE,
            level: SentryEvent.LEVEL_INFO
        });

        expect(result.message).to.deep.equal({
            formatted: 'Hello'
        });
        expect(result.exception).to.equal(undefined);
        expect(result.level).to.equal(SentryEvent.LEVEL_INFO);
    });

    it('Should name the SDK and record the release context', () => {
        const result = new SentryEvent({
            error: new Error('My message'),
            release: 'project@version1'
        });

        expect(result.sdk).to.deep.equal({
            name: 'sentry.javascript.sfcc',
            version: '7.0.0'
        });
        expect(result.contexts.app).to.deep.equal({
            app_name: 'link_sentry',
            app_version: '7.0.0'
        });
        expect(result.contexts.runtime.name).to.equal('SFCC');
        expect(result.contexts.runtime.type).to.equal('javascript');
        expect(result.tags.code_version).to.equal('7.0.0');
        expect(result.tags.instance_type).to.equal('development');
        expect(result.contexts.sfcc).to.deep.equal({
            code_version: '7.0.0',
            instance_type: 'development'
        });
        expect(result.server_name).to.equal('httpHost');
    });

    it('Should generate breadcrumbs.', () => {
        new SentryEvent({
            error: new Error('My message'),
            release: 'project@version1',
            level: SentryEvent.LEVEL_INFO
        });

        expect(breadcrumbsStub.calledOnce).to.be.true;
        expect(breadcrumbsStub.calledWith(request)).to.be.true;
    });

    it('Should generate user info.', () => {
        new SentryEvent({
            error: new Error('My message'),
            release: 'project@version1',
            level: SentryEvent.LEVEL_INFO
        });

        expect(userStub.calledOnce).to.be.true;
        expect(userStub.calledWith(request.httpRemoteAddress, request.session.customer)).to.be.true;
    });

    it('Should generate request info.', () => {
        new SentryEvent({
            error: new Error('My message'),
            release: 'project@version1',
            level: SentryEvent.LEVEL_INFO
        });

        expect(requestStub.calledOnce).to.be.true;
        expect(requestStub.calledWith(request, true)).to.be.true;
    });
});
