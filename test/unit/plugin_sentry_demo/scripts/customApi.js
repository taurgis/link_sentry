'use strict';

const expect = require('chai').expect;
const proxyquire = require('proxyquire').noCallThru();
const sinon = require('sinon');

require('app-module-path').addPath(process.cwd() + '/cartridges');

describe('Sentry demo custom API', () => {
    const render = sinon.stub();
    const createSuccess = sinon.stub();
    const createError = sinon.stub();
    const captureMessage = sinon.stub();
    const captureException = sinon.stub();
    const setTag = sinon.stub();
    const setExtra = sinon.stub();
    const facts = {
        method: 'GET',
        path: '/custom/sentry-demo/v1/organizations/org/messages',
        siteId: 'RefArch',
        scapi: true
    };
    let note;
    let api;

    function load() {
        api = proxyquire('plugin_sentry_demo/cartridge/rest-apis/sentry-demo/script', {
            'dw/system/RESTResponseMgr': {
                createSuccess: createSuccess,
                createError: createError
            },
            '*/cartridge/scripts/Sentry': {
                setTag: setTag,
                setExtra: setExtra,
                captureMessage: captureMessage,
                captureException: captureException,
                withScope: (callback) => callback()
            },
            '*/cartridge/scripts/util/requestContext': {
                safeRequestContext: () => facts
            }
        });
    }

    beforeEach(() => {
        render.reset();
        createSuccess.reset();
        createError.reset();
        captureMessage.reset();
        captureException.reset();
        setTag.reset();
        setExtra.reset();
        note = 'checkout note';
        createSuccess.returns({ render: render });
        createError.returns({ render: render });
        captureMessage.returns({ uuid: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' });
        captureException.returns({ uuid: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' });
        global.request = {
            getHttpParameterMap: () => ({
                get: (name) => ({
                    getStringValue: () => (name === 'c_note' ? note : null)
                })
            })
        };
        load();
    });

    afterEach(() => {
        delete global.request;
    });

    it('exposes both operations as public custom API functions', () => {
        expect(api.captureDemoMessage.public).to.equal(true);
        expect(api.captureDemoFailure.public).to.equal(true);
    });

    it('captures an info message and renders the success document', () => {
        api.captureDemoMessage();

        expect(setTag.calledWith('scapi.api', 'sentry-demo')).to.equal(true);
        expect(setTag.calledWith('scapi.operation', 'captureDemoMessage')).to.equal(true);
        expect(setExtra.calledWith('request', facts)).to.equal(true);
        expect(setExtra.calledWith('note', 'checkout note')).to.equal(true);
        expect(captureMessage.calledOnce).to.equal(true);
        expect(captureMessage.firstCall.args[0]).to.equal('Custom API sentry-demo message');
        expect(captureMessage.firstCall.args[1]).to.equal('info');
        expect(createSuccess.calledOnce).to.equal(true);
        expect(createSuccess.firstCall.args[0]).to.deep.equal({
            captured: true,
            level: 'info',
            eventId: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
        });
        expect(render.calledOnce).to.equal(true);
        expect(captureException.called).to.equal(false);
    });

    it('omits the note extra when c_note is empty', () => {
        note = '';
        api.captureDemoMessage();

        const extraNames = setExtra.getCalls().map((call) => call.args[0]);

        expect(extraNames).to.deep.equal(['request']);
    });

    it('captures the caught exception and renders the problem document', () => {
        api.captureDemoFailure();

        expect(captureException.calledOnce).to.equal(true);
        expect(captureException.firstCall.args[0].message).to.equal('Sentry demo custom API failed');
        expect(setTag.calledWith('scapi.operation', 'captureDemoFailure')).to.equal(true);
        expect(setExtra.calledWith('request', facts)).to.equal(true);
        expect(createError.calledOnce).to.equal(true);
        expect(createError.firstCall.args).to.deep.equal([
            500,
            'sentry-demo-failure',
            'Sentry demo failure',
            'The demo endpoint caught an exception and reported it to Sentry.'
        ]);
        expect(render.calledOnce).to.equal(true);
        expect(createSuccess.called).to.equal(false);
    });
});
