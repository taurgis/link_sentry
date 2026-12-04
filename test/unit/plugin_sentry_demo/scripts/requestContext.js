'use strict';

const expect = require('chai').expect;
const proxyquire = require('proxyquire').noCallThru();

require('app-module-path').addPath(process.cwd() + '/cartridges');

describe('SCAPI request context', () => {
    const getID = () => 'RefArch';
    let context;

    beforeEach(() => {
        global.request = {
            httpMethod: 'GET',
            httpPath: '/product/shopper-products/v1/organizations/org/products/sentry-demo-ok',
            httpQueryString: 'siteId=RefArch&token=secret',
            httpHeaders: {
                authorization: 'Bearer secret',
                cookie: 'sid=1'
            },
            httpRemoteAddress: '203.0.113.10',
            isSCAPI: () => true
        };

        context = proxyquire('plugin_sentry_demo/cartridge/scripts/util/requestContext', {
            'dw/system/Site': {
                getCurrent: () => ({
                    getID: getID
                })
            }
        });
    });

    afterEach(() => {
        delete global.request;
    });

    it('keeps the method, path, and site, and leaves out headers, the query, and the address', () => {
        const facts = context.safeRequestContext();
        const serialized = JSON.stringify(facts);

        expect(facts).to.deep.equal({
            method: 'GET',
            path: '/product/shopper-products/v1/organizations/org/products/sentry-demo-ok',
            siteId: 'RefArch',
            scapi: true
        });
        expect(serialized).to.not.contain('Bearer');
        expect(serialized).to.not.contain('secret');
        expect(serialized).to.not.contain('sid=1');
        expect(serialized).to.not.contain('203.0.113.10');
        expect(serialized).to.not.contain('token=');
    });

    it('returns an empty site id when the current site cannot be read', () => {
        context = proxyquire('plugin_sentry_demo/cartridge/scripts/util/requestContext', {
            'dw/system/Site': {
                getCurrent: () => {
                    throw new Error('no site');
                }
            }
        });

        expect(context.safeRequestContext().siteId).to.equal('');
    });
});
