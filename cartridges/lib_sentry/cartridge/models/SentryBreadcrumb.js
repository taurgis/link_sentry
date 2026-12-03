'use strict';

var forEach = require('*/cartridge/scripts/util/collections').forEach;

/**
 * Navigation breadcrumbs taken from the session click stream.
 * The object serializes as the Sentry breadcrumbs interface: { values: [...] }.
 *
 * @param {dw.system.Request} request - The HTTP request
 * @constructor
 */
function SentryBreadcrumb(request) {
    if (!request || !request.session) {
        return;
    }

    var clickStream = request.session.clickStream;
    var values = [];

    if (clickStream && clickStream.enabled) {
        var previousClick;

        forEach(clickStream.clicks, function (click) {
            values.push({
                timestamp: Math.round(click.timestamp / 1000),
                type: 'navigation',
                category: 'navigation',
                level: 'info',
                data: {
                    from: previousClick ? previousClick.url : null,
                    to: click.url
                }
            });

            previousClick = click;
        });
    }

    this.values = values;
}

module.exports = SentryBreadcrumb;
