'use strict';

var Status = require('dw/system/Status');
var Sentry = require('*/cartridge/scripts/Sentry');
var safeRequestContext = require('*/cartridge/scripts/util/requestContext').safeRequestContext;

var HOOK_NAME = 'dw.ocapi.shop.product.beforeGET';
var DEMO_OK = 'sentry-demo-ok';
var DEMO_ERROR = 'sentry-demo-error';

/**
 * Tags this hook and attaches request facts that contain no headers or shopper data.
 *
 * @param {string} productId - The product id passed to the hook
 */
function tagHook(productId) {
    Sentry.setTag('scapi.hook', HOOK_NAME);
    Sentry.setTag('scapi.resource', 'product');
    Sentry.setExtra('request', safeRequestContext());
    Sentry.setExtra('productId', productId);
}

/**
 * Reports one of the demo product ids.
 * sentry-demo-ok sends an info message. sentry-demo-error sends the caught exception.
 *
 * @param {string} productId - sentry-demo-ok or sentry-demo-error
 * @return {dw.system.Status|null} - The error status, or null so the hook returns nothing
 */
function reportDemoProduct(productId) {
    try {
        if (productId === DEMO_ERROR) {
            throw new Error('Sentry demo product hook failed');
        }

        Sentry.withScope(function () {
            tagHook(productId);
            Sentry.captureMessage('Shopper product beforeGET completed', 'info');
        });

        return null;
    } catch (e) {
        Sentry.withScope(function () {
            tagHook(productId);
            Sentry.captureException(e);
        });

        var status = new Status(Status.ERROR, 'SENTRY_DEMO', 'Product hook failed');

        status.addDetail('productId', productId);

        return status;
    }
}

/**
 * beforeGET for Shopper Products GET /products/{id}.
 * A returned Status.ERROR becomes the HTTP 400 hook fault. Returning nothing lets the
 * system implementation, and any later hook, run. Status.OK is not returned: a shopper
 * hook that returns a value skips the system implementation.
 *
 * The demo reports only the product ids sentry-demo-ok and sentry-demo-error.
 * Any other id is left alone, so a normal product GET does not send an event.
 *
 * @param {string} productId - The requested product id
 * @return {dw.system.Status|undefined} - Status.ERROR, or undefined to continue
 */
function beforeGET(productId) {
    var status = null;

    if (productId === DEMO_OK || productId === DEMO_ERROR) {
        status = reportDemoProduct(productId);
    }

    return status || undefined;
}

exports.beforeGET = beforeGET;
