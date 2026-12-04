'use strict';

const expect = require('chai').expect;
const proxyquire = require('proxyquire').noCallThru();
const sinon = require('sinon');

require('app-module-path').addPath(process.cwd() + '/cartridges');

describe('Shopper product beforeGET hook', () => {
    const captureMessage = sinon.stub();
    const captureException = sinon.stub();
    const setTag = sinon.stub();
    const setExtra = sinon.stub();
    const facts = {
        method: 'GET',
        path: '/product/shopper-products/v1/organizations/org/products/sentry-demo-error',
        siteId: 'RefArch',
        scapi: true
    };

    function Status(status, code, message) {
        this.status = status;
        this.code = code;
        this.message = message;
        this.details = {};
    }

    Status.ERROR = 1;
    Status.OK = 0;
    Status.prototype.addDetail = function addDetail(key, value) {
        this.details[key] = value;
    };

    function load() {
        return proxyquire('plugin_sentry_demo/cartridge/scripts/hooks/scapi/product', {
            'dw/system/Status': Status,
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
        captureMessage.reset();
        captureException.reset();
        setTag.reset();
        setExtra.reset();
        captureMessage.returns({ uuid: 'cccccccccccccccccccccccccccccccc' });
        captureException.returns({ uuid: 'dddddddddddddddddddddddddddddddd' });
    });

    it('sends an info message for sentry-demo-ok and returns nothing', () => {
        const hook = load();
        const result = hook.beforeGET('sentry-demo-ok');

        expect(result).to.equal(undefined);
        expect(captureMessage.calledOnce).to.equal(true);
        expect(captureMessage.firstCall.args).to.deep.equal([
            'Shopper product beforeGET completed',
            'info'
        ]);
        expect(setTag.calledWith('scapi.hook', 'dw.ocapi.shop.product.beforeGET')).to.equal(true);
        expect(setTag.calledWith('scapi.resource', 'product')).to.equal(true);
        expect(setExtra.calledWith('request', facts)).to.equal(true);
        expect(setExtra.calledWith('productId', 'sentry-demo-ok')).to.equal(true);
        expect(captureException.called).to.equal(false);
    });

    it('captures the exception and returns Status.ERROR for sentry-demo-error', () => {
        const hook = load();
        const result = hook.beforeGET('sentry-demo-error');

        expect(captureException.calledOnce).to.equal(true);
        expect(captureException.firstCall.args[0].message).to.equal('Sentry demo product hook failed');
        expect(setExtra.calledWith('productId', 'sentry-demo-error')).to.equal(true);
        expect(result).to.be.an.instanceOf(Status);
        expect(result.status).to.equal(Status.ERROR);
        expect(result.code).to.equal('SENTRY_DEMO');
        expect(result.message).to.equal('Product hook failed');
        expect(result.details).to.deep.equal({ productId: 'sentry-demo-error' });
        expect(captureMessage.called).to.equal(false);
    });

    it('does not call Sentry for a normal product id', () => {
        const hook = load();
        const result = hook.beforeGET('701642923411M');

        expect(result).to.equal(undefined);
        expect(captureMessage.called).to.equal(false);
        expect(captureException.called).to.equal(false);
        expect(setTag.called).to.equal(false);
    });
});
