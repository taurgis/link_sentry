'use strict';

const expect = require('chai').expect;

require('app-module-path').addPath(process.cwd() + '/cartridges');

const dsn = require('lib_sentry/cartridge/scripts/util/dsn');

describe('DSN', () => {
    const fakeDsn = 'https://publickey@o0.ingest.us.sentry.io/42';

    it('Should reject a value that is not a DSN.', () => {
        expect(dsn.parseDSN('')).to.equal(null);
        expect(dsn.parseDSN('https://o0.ingest.sentry.io/42')).to.equal(null);
        expect(dsn.parseDSN(null)).to.equal(null);
    });

    it('Should parse a regional ingest DSN.', () => {
        expect(dsn.parseDSN(fakeDsn)).to.deep.equal({
            protocol: 'https',
            publicKey: 'publickey',
            secretKey: null,
            host: 'o0.ingest.us.sentry.io',
            port: null,
            path: '',
            projectId: '42'
        });
    });

    it('Should parse a self-hosted DSN with a port and a path.', () => {
        const parsed = dsn.parseDSN('http://publickey:secret@sentry.example.com:9000/prefix/7');

        expect(parsed.host).to.equal('sentry.example.com');
        expect(parsed.port).to.equal('9000');
        expect(parsed.path).to.equal('/prefix');
        expect(parsed.projectId).to.equal('7');
        expect(parsed.secretKey).to.equal('secret');
    });

    it('Should build the envelope endpoint without the public key.', () => {
        const parsed = dsn.parseDSN(fakeDsn);

        expect(dsn.getEnvelopeEndpoint(parsed)).to.equal(
            'https://o0.ingest.us.sentry.io/api/42/envelope/'
        );
    });

    it('Should build an auth header without sentry_timestamp.', () => {
        const parsed = dsn.parseDSN(fakeDsn);
        const header = dsn.getAuthHeader(parsed, 'sentry.javascript.sfcc', '7.0.0');

        expect(header).to.equal(
            'Sentry sentry_version=7, sentry_client=sentry.javascript.sfcc/7.0.0, sentry_key=publickey'
        );
        expect(header).to.not.contain('sentry_timestamp');
        expect(header).to.not.contain('sentry_key= ');
    });
});
