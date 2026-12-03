'use strict';

var Logger = require('dw/system/Logger').getLogger('sentry');

/**
 * Adds the Client Side JS for Sentry.
 */
function htmlHead() {
    var sentryHelper = require('*/cartridge/scripts/helpers/sentryHelper');
    var sentryConfig = require('*/cartridge/config/sentry');
    var DSN = sentryHelper.getDSN();

    Logger.debug('Sentry :: DSN is configured.');

    if (!empty(DSN)) {
        var renderTemplate = require('dw/template/ISML').renderTemplate;
        var staticUrl = require('dw/web/URLUtils').staticURL('/js/sentry.js');
        var release = typeof sentryHelper.buildRelease === 'function'
            ? sentryHelper.buildRelease(sentryHelper.getProjectName(), sentryConfig['code-version'])
            : sentryConfig['code-version'];
        var sampleRate = typeof sentryHelper.getSampleRate === 'function'
            ? sentryHelper.getSampleRate()
            : 1;
        var environment = typeof sentryHelper.getEnvironment === 'function'
            ? (sentryHelper.getEnvironment() || '')
            : '';
        var ignoreErrors = typeof sentryHelper.getIgnoreErrors === 'function'
            ? sentryHelper.getIgnoreErrors()
            : [];
        var denyUrls = typeof sentryHelper.getDenyUrls === 'function'
            ? sentryHelper.getDenyUrls()
            : [];
        var tunnelUrl = '';
        var urlUtils;

        if (typeof sentryHelper.getTunnelEnabled === 'function' && sentryHelper.getTunnelEnabled()) {
            urlUtils = require('dw/web/URLUtils');

            if (typeof urlUtils.url === 'function') {
                var tunnel = urlUtils.url('Sentry-Tunnel');

                tunnelUrl = tunnel && typeof tunnel.toString === 'function' ? tunnel.toString() : tunnel;
            }
        }

        renderTemplate('sentry/tag', {
            DSN: DSN,
            release: release,
            codeVersion: release,
            sampleRate: sampleRate,
            environment: environment,
            ignoreErrors: ignoreErrors && ignoreErrors.join ? ignoreErrors.join('|') : '',
            denyUrls: denyUrls && denyUrls.join ? denyUrls.join('|') : '',
            tunnelUrl: tunnelUrl || '',
            scriptUrl: staticUrl && typeof staticUrl.toString === 'function' ? staticUrl.toString() : staticUrl
        });
    }
}

module.exports = {
    htmlHead: htmlHead
};
