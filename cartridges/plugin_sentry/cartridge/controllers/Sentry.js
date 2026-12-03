'use strict';

var server = require('server');

/**
 * Forwards a browser envelope to the site DSN.
 * The browser SDK posts here when sentryTunnelEnabled is true.
 *
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 * @param {Function} next - Next call in the middleware chain
 */
function tunnel(req, res, next) {
    var body = '';
    var outcome;

    if (request.httpParameterMap && typeof request.httpParameterMap.getRequestBodyAsString === 'function') {
        body = request.httpParameterMap.getRequestBodyAsString() || '';
    } else if (request.httpParameterMap && request.httpParameterMap.requestBodyAsString) {
        body = request.httpParameterMap.requestBodyAsString;
    }

    outcome = require('*/cartridge/scripts/helpers/sentryHelper').forwardTunnel(body);
    res.setStatusCode(outcome.status || 400);
    res.setContentType('application/json');
    res.print(outcome.text || '{}');
    next();
}

server.post('Tunnel', tunnel);

module.exports = server.exports();
