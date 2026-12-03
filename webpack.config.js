'use strict';

var path = require('path');
var sgmfScripts = require('sgmf-scripts');

module.exports = [{
    mode: 'production',
    name: 'js',
    entry: sgmfScripts.createJsPath(),
    output: {
        path: path.resolve('./cartridges/plugin_sentry/cartridge/static'),
        filename: '[name].js'
    },
    resolve: {
        alias: {
            // The CJS entry re-exports Replay and Feedback, and webpack cannot drop
            // them. The ESM production build is marked side-effect free, so a named
            // import of init keeps the error client and leaves those packages out.
            '@sentry/browser': path.resolve(
                __dirname,
                'node_modules/@sentry/browser/build/npm/esm/prod/index.js'
            )
        }
    }
}];
