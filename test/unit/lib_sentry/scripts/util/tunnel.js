'use strict';

const expect = require('chai').expect;

require('app-module-path').addPath(process.cwd() + '/cartridges');

const tunnel = require('lib_sentry/cartridge/scripts/util/tunnel');

const configured = 'https://public@o0.ingest.sentry.io/42';

describe('Tunnel', () => {
    function envelope(dsn) {
        return JSON.stringify({ dsn: dsn, event_id: 'abcdef0123456789abcdef0123456789' }) + '\n{}\n';
    }

    it('Should accept an envelope for the configured project.', () => {
        expect(tunnel.acceptTunnel(envelope(configured), configured)).to.deep.equal({
            ok: true,
            status: 200
        });
    });

    it('Should refuse a different project, a huge body, and a body that is not an envelope.', () => {
        expect(tunnel.acceptTunnel(envelope('https://other@o0.ingest.sentry.io/42'), configured).status)
            .to.equal(400);
        expect(tunnel.acceptTunnel(envelope('https://public@example.test/42'), configured).status)
            .to.equal(400);
        expect(tunnel.acceptTunnel('not-json\n', configured).status).to.equal(400);
        expect(tunnel.acceptTunnel('', configured).status).to.equal(400);

        const huge = envelope(configured) + new Array(tunnel.MAX_BODY_LENGTH).join('x');

        expect(tunnel.acceptTunnel(huge, configured).status).to.equal(413);
    });
});
