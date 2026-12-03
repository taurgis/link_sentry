'use strict';

const expect = require('chai').expect;

require('app-module-path').addPath(process.cwd() + '/cartridges');

const filters = require('lib_sentry/cartridge/scripts/util/filters');

describe('Filters', () => {
    it('Should split patterns on newlines, commas, and pipes.', () => {
        expect(filters.splitPatterns('one\ntwo, three|four')).to.deep.equal([
            'one', 'two', 'three', 'four'
        ]);
        expect(filters.splitPatterns('')).to.deep.equal([]);
        expect(filters.splitPatterns(null)).to.deep.equal([]);
    });

    it('Should ignore an event whose message contains a pattern.', () => {
        const event = {
            message: { formatted: 'please ignore-me now' },
            exception: { values: [{ type: 'Error', value: 'other' }] }
        };

        expect(filters.isIgnored(event, ['ignore-me'])).to.be.true;
        expect(filters.isIgnored(event, ['missing'])).to.be.false;
        expect(filters.isIgnored({
            exception: { values: [{ type: 'SocketError', value: 'reset' }] }
        }, ['SocketError'])).to.be.true;
    });

    it('Should deny an event by request URL, transaction, or frame filename.', () => {
        const event = {
            transaction: 'Home-Show',
            request: { url: 'https://shop.example/denied-path' },
            exception: {
                values: [{
                    stacktrace: {
                        frames: [{ filename: 'cartridge/scripts/ok.js' }]
                    }
                }]
            }
        };

        expect(filters.isDenied(event, ['denied-path'])).to.be.true;
        expect(filters.isDenied(event, ['Home-Show'])).to.be.true;
        expect(filters.isDenied(event, ['scripts/ok.js'])).to.be.true;
        expect(filters.isDenied(event, ['other'])).to.be.false;
    });
});
