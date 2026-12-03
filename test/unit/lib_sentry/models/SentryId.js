'use strict';

const expect = require('chai').expect;
const proxyQuire = require('proxyquire').noCallThru();

require('app-module-path').addPath(process.cwd() + '/cartridges');

const defaultUUID = '0123456789abcdef0123456789abcdef';

var SentryId = proxyQuire('lib_sentry/cartridge/models/SentryId', {
    'dw/util/UUIDUtils': {
        createUUID: () => defaultUUID
    }
});

describe('Model - Sentry ID', () => {
    it('Should use a generated UUID if none is passed.', () => {
        var result = new SentryId();

        expect(result.uuid).to.equal('0123456789abcdef0123456789abcdef');
    });

    it('Should not allow a short UUID to be used.', () => {
        expect(function () {
            new SentryId('short');
        }).to.throw('UUID needs to be 32 hexadecimal characters.');
    });

    it('Should fold a platform UUID instead of padding it with zeros.', () => {
        const PlatformSentryId = proxyQuire('lib_sentry/cartridge/models/SentryId', {
            'dw/util/UUIDUtils': {
                createUUID: () => 'bcKMa2TtiYk2YlXz0l0l0abcde'
            }
        });
        var result = new PlatformSentryId();

        expect(result.uuid).to.have.length(32);
        expect(result.uuid).to.match(/^[0-9a-f]{32}$/);
        expect(result.uuid).to.not.match(/0{8,}$/);
    });

    it('Should strip dashes from generated UUIDs.', () => {
        const DashedSentryId = proxyQuire('lib_sentry/cartridge/models/SentryId', {
            'dw/util/UUIDUtils': {
                createUUID: () => '550E8400-E29B-41D4-A716-446655440000'
            }
        });
        var result = new DashedSentryId();

        expect(result.uuid).to.equal('550e8400e29b41d4a716446655440000');
        expect(result.uuid).to.have.length(32);
    });

    it('Should allow for a custom UUID to be used.', () => {
        const customUUID = 'abcdef0123456789abcdef0123456789';
        var result = new SentryId(customUUID);

        expect(result.uuid).to.equal(customUUID);
    });

    it('Should return the UUID when using toString.', () => {
        var result = new SentryId();

        expect(result.toString()).to.equal('0123456789abcdef0123456789abcdef');
    });
});
