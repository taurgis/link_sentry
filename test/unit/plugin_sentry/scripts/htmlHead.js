'use strict';

const expect = require('chai').expect;
const proxyquire = require('proxyquire').noCallThru();
const sinon = require('sinon');

require('app-module-path').addPath(process.cwd() + '/cartridges');

describe('htmlHead hook', () => {
    const renderTemplate = sinon.stub();
    const debug = sinon.stub();
    let htmlHead;

    before(() => {
        global.empty = function empty(value) {
            return value === null || value === undefined || value === '';
        };
    });

    beforeEach(() => {
        renderTemplate.reset();
        debug.reset();
        htmlHead = proxyquire('plugin_sentry/cartridge/scripts/hooks/sentry/htmlHead', {
            'dw/system/Logger': {
                getLogger: () => ({ debug: debug })
            },
            '*/cartridge/scripts/helpers/sentryHelper': {
                getDSN: () => 'https://public@o0.ingest.sentry.io/1',
                getProjectName: () => 'link_sentry',
                buildRelease: (projectName, codeVersion) => projectName + '@' + codeVersion,
                getSampleRate: () => 1
            },
            '*/cartridge/config/sentry': {
                'code-version': '7.0.0'
            },
            'dw/template/ISML': {
                renderTemplate: renderTemplate
            },
            'dw/web/URLUtils': {
                staticURL: () => ({
                    toString: () => '/on/demandware.static/sentry.js'
                })
            }
        }).htmlHead;
    });

    after(() => {
        delete global.empty;
    });

    it('prints the browser script at the hook, not through the asset list', () => {
        htmlHead();

        expect(renderTemplate.calledOnce).to.be.true;
        const model = renderTemplate.firstCall.args[1];

        expect(renderTemplate.firstCall.args[0]).to.equal('sentry/tag');
        expect(model.scriptUrl).to.equal('/on/demandware.static/sentry.js');
        expect(model.release).to.equal('link_sentry@7.0.0');
        expect(model.DSN).to.equal('https://public@o0.ingest.sentry.io/1');
        expect(debug.called).to.be.true;
        debug.getCalls().forEach((call) => {
            expect(String(call.args)).to.not.contain('https://public@');
        });
    });

    it('does not render when the DSN is empty', () => {
        htmlHead = proxyquire('plugin_sentry/cartridge/scripts/hooks/sentry/htmlHead', {
            'dw/system/Logger': {
                getLogger: () => ({ debug: debug })
            },
            '*/cartridge/scripts/helpers/sentryHelper': {
                getDSN: () => ''
            },
            '*/cartridge/config/sentry': {
                'code-version': '7.0.0'
            },
            'dw/template/ISML': {
                renderTemplate: renderTemplate
            },
            'dw/web/URLUtils': {
                staticURL: () => ''
            }
        }).htmlHead;

        htmlHead();

        expect(renderTemplate.called).to.be.false;
    });
});
