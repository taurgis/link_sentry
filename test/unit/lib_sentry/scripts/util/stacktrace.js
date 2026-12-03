'use strict';

const expect = require('chai').expect;

require('app-module-path').addPath(process.cwd() + '/cartridges');

const stacktrace = require('lib_sentry/cartridge/scripts/util/stacktrace');

describe('Stacktrace', () => {
    it('Should return no frames for an empty stack.', () => {
        expect(stacktrace.parseStack('')).to.deep.equal([]);
        expect(stacktrace.parseStack(null)).to.deep.equal([]);
    });

    it('Should parse V8 frames oldest first and mark cartridge scripts as in-app.', () => {
        const stack = [
            'Error: boom',
            '    at fail (cartridge/scripts/foo.js:10:4)',
            '    at wrap (/node_modules/mocha/index.js:2:1)'
        ].join('\n');

        expect(stacktrace.parseStack(stack)).to.deep.equal([{
            filename: '/node_modules/mocha/index.js',
            function: 'wrap',
            lineno: 2,
            colno: 1,
            in_app: false
        }, {
            filename: 'cartridge/scripts/foo.js',
            function: 'fail',
            lineno: 10,
            colno: 4,
            in_app: true
        }]);
    });

    it('Should parse Rhino frames that put the function after the file.', () => {
        const frames = stacktrace.parseStack('    at cartridge/scripts/foo.js:18 (execute)');

        expect(frames).to.deep.equal([{
            filename: 'cartridge/scripts/foo.js',
            function: 'execute',
            lineno: 18,
            in_app: true
        }]);
    });

    it('Should parse Rhino frames.', () => {
        const frames = stacktrace.parseStack('fail@cartridge/scripts/foo.js:10');

        expect(frames).to.deep.equal([{
            filename: 'cartridge/scripts/foo.js',
            function: 'fail',
            lineno: 10,
            in_app: true
        }]);
    });
});
