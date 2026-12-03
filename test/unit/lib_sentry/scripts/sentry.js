'use strict';

const expect = require('chai').expect;
const proxyQuire = require('proxyquire').noCallThru();
const sinon = require('sinon');

require('app-module-path').addPath(process.cwd() + '/cartridges');

let Sentry;
const sentryEventStub = sinon.stub();
const sentryOptionsStub = sinon.stub();
const eventProcessorsStub = sinon.stub();
const hasHookStub = sinon.stub();
const callHookStub = sinon.stub();
const sendEventStub = sinon.stub();

describe('Sentry', () => {
    beforeEach(() => {
        sentryEventStub.reset();
        sentryOptionsStub.reset();
        eventProcessorsStub.reset();
        hasHookStub.reset();
        callHookStub.reset();
        sendEventStub.reset();

        Sentry = proxyQuire('lib_sentry/cartridge/scripts/Sentry', {
            '*/cartridge/models/SentryEvent': sentryEventStub,
            '*/cartridge/models/SentryOptions': sentryOptionsStub,
            '*/cartridge/scripts/helpers/sentryHelper': {
                getDSN: () => 'DSN',
                getProjectName: () => 'ProjectID'
            },
            '*/cartridge/config/sentry': require('lib_sentry/cartridge/config/sentry')
        });
    });

    it('Should set initialized to false when calling Sentry.', () => {
        expect(Sentry.initialized).to.be.false;
    });

    it('Should set initialized to true when initializing Sentry.', () => {
        Sentry.init();
        expect(Sentry.initialized).to.be.true;
    });

    it('Should fall back to default options if no options are passed.', () => {
        Sentry.init();

        expect(sentryOptionsStub.calledOnce).to.be.true;
        expect(Sentry.options).to.not.be.null;
        expect(Sentry.options).to.not.be.undefined;
    });

    it('Should use the passed options to initialize Sentry.', () => {
        const dummyOptions = {
            dsn: 'my_dsn'
        };

        Sentry.init(dummyOptions);

        expect(sentryOptionsStub.calledTwice).to.be.true;
        expect(sentryOptionsStub.calledWithExactly(dummyOptions)).to.be.true;
    });

    it('Should be able to get the options.', () => {
        const dummyOptions = {
            dsn: 'my_dsn'
        };

        Sentry.init(dummyOptions);
        expect(sentryOptionsStub.calledWithExactly(dummyOptions)).to.be.true;
        expect(Sentry.getOptions()).to.not.be.undefined;
        expect(Sentry.getOptions()).to.not.be.null;
    });

    it('Should return the default options if Sentry has not been initizalized.', () => {
        expect(Sentry.getOptions()).to.not.be.undefined;
        expect(Sentry.getOptions()).to.not.be.null;
    });

    describe('SentryEvent - CaptureException', () => {
        beforeEach(() => {
            Sentry = proxyQuire('lib_sentry/cartridge/scripts/Sentry', {
                '*/cartridge/models/SentryEvent': sentryEventStub,
                '*/cartridge/models/SentryOptions': function () {
                    this.getEventProcessors = eventProcessorsStub;
                    this.release = '5.3.0';
                },
                '*/cartridge/scripts/helpers/sentryHelper': {
                    getDSN: () => 'DSN',
                    getProjectName: () => 'ProjectID',
                    sendEvent: sendEventStub
                },
                '*/cartridge/config/sentry': require('lib_sentry/cartridge/config/sentry'),
                'dw/system/HookMgr': {
                    hasHook: hasHookStub,
                    callHook: callHookStub
                }
            });
        });

        it('Should initialize Sentry with the default options if it has not been initialized.', () => {
            eventProcessorsStub.returns([]);
            Sentry.captureException(new Error('My Error'));

            expect(Sentry.initialized).to.be.true;
        });

        it('Should create the sentry event based on the error.', () => {
            eventProcessorsStub.returns([]);
            const dummyError = new Error('My Error');

            Sentry.captureException(dummyError);

            expect(sentryEventStub.calledWith(sinon.match({
                error: dummyError,
                eventType: undefined, // because of the stubbing
                release: '5.3.0',
                level: undefined // because of the stubbing
            }))).to.be.true;

            expect(sendEventStub.calledOnce).to.be.true;
        });

        it('Should process the created event with all registered processors.', () => {
            const dummyProcessor = {
                process: sinon.stub()
            };
            eventProcessorsStub.returns([dummyProcessor]);

            Sentry.captureException(new Error('My Error'));

            expect(dummyProcessor.process.calledOnce).to.be.true;
        });

        it('Should not call the beforeSend hook if no hook has been registered.', () => {
            eventProcessorsStub.returns([]);
            hasHookStub.returns(false);

            Sentry.captureException(new Error('My Error'));

            expect(hasHookStub.calledOnce).to.be.true;
            expect(callHookStub.calledOnce).to.be.false;
        });

        it('Should call the beforeSend hook if a hook has been registered.', () => {
            eventProcessorsStub.returns([]);
            hasHookStub.returns(true);

            Sentry.captureException(new Error('My Error'));

            expect(hasHookStub.calledOnce).to.be.true;
            expect(callHookStub.calledOnce).to.be.true;
        });
    });

    describe('SentryEvent - captureMessage', () => {
        beforeEach(() => {
            Sentry = proxyQuire('lib_sentry/cartridge/scripts/Sentry', {
                '*/cartridge/models/SentryEvent': sentryEventStub,
                '*/cartridge/models/SentryOptions': function () {
                    this.getEventProcessors = eventProcessorsStub;
                    this.release = '5.3.0';
                },
                '*/cartridge/scripts/helpers/sentryHelper': {
                    getDSN: () => 'DSN',
                    getProjectName: () => 'ProjectID',
                    sendEvent: sendEventStub
                },
                '*/cartridge/config/sentry': require('lib_sentry/cartridge/config/sentry'),
                'dw/system/HookMgr': {
                    hasHook: hasHookStub,
                    callHook: callHookStub
                }
            });
        });

        it('Should initialize Sentry with the default options if it has not been initialized.', () => {
            eventProcessorsStub.returns([]);
            Sentry.captureMessage('My Message');

            expect(Sentry.initialized).to.be.true;
        });

        it('Should create the sentry event based on the error.', () => {
            eventProcessorsStub.returns([]);
            const dummyMessage = 'My message';

            Sentry.captureMessage(dummyMessage);

            expect(sentryEventStub.calledWith(sinon.match({
                eventType: undefined, // because of the stubbing
                release: '5.3.0',
                message: dummyMessage,
                level: undefined // because of the stubbing
            }))).to.be.true;

            expect(sendEventStub.calledOnce).to.be.true;
        });

        it('Should pass a level through to the event.', () => {
            eventProcessorsStub.returns([]);
            Sentry.clearScope();

            Sentry.captureMessage('My message', 'warning');

            expect(sentryEventStub.calledWith(sinon.match({
                message: 'My message',
                level: 'warning'
            }))).to.be.true;
        });

        it('Should copy tags, extras, fingerprint and breadcrumbs onto the event.', () => {
            eventProcessorsStub.returns([]);
            hasHookStub.returns(false);
            Sentry.clearScope();
            Sentry.setTag('run', 'abc');
            Sentry.setExtra('sku', 'hat');
            Sentry.setFingerprint(['checkout']);
            Sentry.addBreadcrumb({ message: 'added', category: 'cart' });

            Sentry.captureMessage('scoped');

            const event = sendEventStub.firstCall.args[0];

            expect(event.tags.run).to.equal('abc');
            expect(event.extra.sku).to.equal('hat');
            expect(event.fingerprint).to.deep.equal(['checkout']);
            expect(event.breadcrumbs.values[0].message).to.equal('added');
            expect(event.breadcrumbs.values[0].category).to.equal('cart');
            Sentry.clearScope();
        });
    });

    describe('SentryEvent - captureEvent', () => {
        beforeEach(() => {
            Sentry = proxyQuire('lib_sentry/cartridge/scripts/Sentry', {
                '*/cartridge/models/SentryEvent': sentryEventStub,
                '*/cartridge/models/SentryOptions': function () {
                    this.getEventProcessors = eventProcessorsStub;
                    this.release = '5.3.0';
                },
                '*/cartridge/scripts/helpers/sentryHelper': {
                    getDSN: () => 'DSN',
                    getProjectName: () => 'ProjectID',
                    sendEvent: sendEventStub
                },
                '*/cartridge/config/sentry': require('lib_sentry/cartridge/config/sentry'),
                'dw/system/HookMgr': {
                    hasHook: hasHookStub,
                    callHook: callHookStub
                }
            });
        });

        it('Should initialize Sentry with the default options if it has not been initialized.', () => {
            eventProcessorsStub.returns([]);
            Sentry.captureEvent(sentryEventStub);

            expect(Sentry.initialized).to.be.true;
        });

        it('Should process the passed event with all registered processors.', () => {
            const dummyProcessor = {
                process: sinon.stub()
            };
            eventProcessorsStub.returns([dummyProcessor]);

            Sentry.captureEvent(sentryEventStub);

            expect(dummyProcessor.process.calledOnce).to.be.true;
        });

        it('Should not call the beforeSend hook if no hook has been registered.', () => {
            eventProcessorsStub.returns([]);
            hasHookStub.returns(false);

            Sentry.captureEvent(sentryEventStub);

            expect(hasHookStub.calledOnce).to.be.true;
            expect(callHookStub.calledOnce).to.be.false;
        });

        it('Should call the beforeSend hook if a hook has been registered.', () => {
            eventProcessorsStub.returns([]);
            hasHookStub.returns(true);

            Sentry.captureEvent(sentryEventStub);

            expect(hasHookStub.calledOnce).to.be.true;
            expect(callHookStub.calledOnce).to.be.true;
        });
    });
});
