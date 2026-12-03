'use strict';

const expect = require('chai').expect;

require('app-module-path').addPath(process.cwd() + '/cartridges');

const scrub = require('lib_sentry/cartridge/scripts/util/scrub');

describe('Scrub', () => {
    it('Should recognise sensitive headers regardless of case.', () => {
        expect(scrub.isSensitiveHeader('Authorization')).to.equal(true);
        expect(scrub.isSensitiveHeader('cookie')).to.equal(true);
        expect(scrub.isSensitiveHeader('x-custom')).to.equal(false);
    });

    it('Should replace sensitive query values and keep the rest.', () => {
        expect(scrub.scrubQueryString('q=boots&password=secret&token=abc')).to.equal(
            'q=boots&password=[Filtered]&token=[Filtered]'
        );
    });

    it('Should scrub the query string of a URL and keep the fragment.', () => {
        expect(scrub.scrubUrl('https://shop.example/search?password=secret&q=boots#results')).to.equal(
            'https://shop.example/search?password=[Filtered]&q=boots#results'
        );
    });
});
