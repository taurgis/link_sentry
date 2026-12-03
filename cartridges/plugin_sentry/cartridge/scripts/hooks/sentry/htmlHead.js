'use strict';

var Logger = require('dw/system/Logger').getLogger('sentry');

/**
 * Adds the Client Side JS for Sentry.
 */
function htmlHead() {
    var sentryHelper = require('*/cartridge/scripts/helpers/sentryHelper');
    var sentryConfig = require('*/cartridge/config/sentry');
    var DSN = sentryHelper.getDSN();

    Logger.debug('Sentry :: DSN found with config value: {0}', DSN);

    if (!empty(DSN)) {
        var renderTemplate = require('dw/template/ISML').renderTemplate;
        var release = typeof sentryHelper.buildRelease === 'function'
            ? sentryHelper.buildRelease(sentryHelper.getProjectName(), sentryConfig['code-version'])
            : sentryConfig['code-version'];
        var sampleRate = typeof sentryHelper.getSampleRate === 'function'
            ? sentryHelper.getSampleRate()
            : 1;

        renderTemplate('sentry/tag', {
            DSN: DSN,
            release: release,
            codeVersion: release,
            sampleRate: sampleRate
        });
    }
}

module.exports = {
    htmlHead: htmlHead
};
