'use strict';

var map = require('*/cartridge/scripts/util/collections').map;

/**
 * Information about the shopper who triggered an event.
 * Custom attributes are stored on user.data, which is the field Sentry keeps.
 * customer_groups is also copied to the top level so existing queries keep working.
 *
 * @param {string|null} ipAddress - The shopper IP, or null when PII is disabled
 * @param {dw.customer.Customer} customer - The customer
 * @constructor
 */
function SentryUser(ipAddress, customer) {
    this.data = {};

    if (ipAddress) {
        this.ip_address = ipAddress;
    }

    if (!customer) {
        return;
    }

    if (customer.customerGroups) {
        var customerGroups = map(customer.customerGroups, function (customerGroup) {
            return customerGroup.ID;
        }).join(', ');

        this.customer_groups = customerGroups;
        this.data.customer_groups = customerGroups;
    }

    if (customer.authenticated && customer.profile && customer.profile.customerNo) {
        this.id = customer.profile.customerNo;
    }
}

module.exports = SentryUser;
