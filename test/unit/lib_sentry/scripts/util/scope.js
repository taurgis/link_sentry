'use strict';

const expect = require('chai').expect;

require('app-module-path').addPath(process.cwd() + '/cartridges');

const scope = require('lib_sentry/cartridge/scripts/util/scope');

describe('Scope', () => {
    beforeEach(() => {
        scope.clearScope();
    });

    it('Should copy tags, user, and breadcrumbs onto an event.', () => {
        const event = { tags: { site_id: 'RefArch' } };

        scope.setTag('run', 'abc');
        scope.setUser({ id: 'shopper', email: 'shopper@example.com' });
        scope.addBreadcrumb({ category: 'cart', message: 'added', level: 'info' });
        scope.applyScope(event);

        expect(event.tags).to.deep.equal({ site_id: 'RefArch', run: 'abc' });
        expect(event.user.id).to.equal('shopper');
        expect(event.user.email).to.equal('shopper@example.com');
        expect(event.breadcrumbs.values[0].message).to.equal('added');
    });

    it('Should restore values after withScope.', () => {
        const event = {};

        scope.setTag('run', 'outer');
        scope.withScope((api) => {
            api.setTag('run', 'inner');
            api.setExtra('sku', 'hat');
        });
        scope.applyScope(event);

        expect(event.tags.run).to.equal('outer');
        expect(event.extra).to.equal(undefined);
    });
});
