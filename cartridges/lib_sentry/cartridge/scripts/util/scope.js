'use strict';

/**
 * Request scope for tags, extras, user, breadcrumbs, and fingerprint.
 * The scope lives on request.custom so a cached cartridge script cannot leak
 * one shopper's data into the next request. A job with no request uses a
 * module fallback; call clearScope between those runs.
 */

var fallbackScope = null;
var fallbackTrace = null;

/**
 * Creates an empty scope.
 *
 * @return {Object} - The scope
 */
function blankScope() {
    return {
        tags: {},
        extra: {},
        user: null,
        fingerprint: null,
        breadcrumbs: [],
        level: null
    };
}

/**
 * Copies a plain object.
 *
 * @param {Object|null} source - The object to copy
 * @return {Object} - The copy
 */
function copyMap(source) {
    var copy = {};

    if (!source) {
        return copy;
    }

    Object.keys(source).forEach(function (key) {
        copy[key] = source[key];
    });

    return copy;
}

/**
 * Copies a scope so withScope can restore it.
 *
 * @param {Object} scope - The scope
 * @return {Object} - The snapshot
 */
function copyScope(scope) {
    return {
        tags: copyMap(scope.tags),
        extra: copyMap(scope.extra),
        user: scope.user ? copyMap(scope.user) : null,
        fingerprint: scope.fingerprint ? scope.fingerprint.slice() : null,
        breadcrumbs: scope.breadcrumbs.slice(),
        level: scope.level
    };
}

/**
 * Writes a snapshot back onto a scope object.
 *
 * @param {Object} scope - The live scope
 * @param {Object} snapshot - The snapshot
 */
function restoreScope(scope, snapshot) {
    var current = scope;

    current.tags = snapshot.tags;
    current.extra = snapshot.extra;
    current.user = snapshot.user;
    current.fingerprint = snapshot.fingerprint;
    current.breadcrumbs = snapshot.breadcrumbs;
    current.level = snapshot.level;
}

/**
 * Returns the current request when the runtime has one.
 *
 * @return {dw.system.Request|null} - The request
 */
function currentRequest() {
    if (typeof request === 'undefined' || !request) {
        return null;
    }

    return request;
}

/**
 * Returns the scope for this request.
 *
 * @return {Object} - The scope
 */
function getScope() {
    var current = currentRequest();

    if (current && current.custom) {
        try {
            if (!current.custom.sentryScope) {
                current.custom.sentryScope = blankScope();
            }

            return current.custom.sentryScope;
        } catch (e) {
            fallbackScope = fallbackScope || blankScope();

            return fallbackScope;
        }
    }

    if (!fallbackScope) {
        fallbackScope = blankScope();
    }

    return fallbackScope;
}

/**
 * Clears the current scope.
 */
function clearScope() {
    var blank = blankScope();
    var current = currentRequest();

    if (current && current.custom) {
        try {
            current.custom.sentryScope = blank;

            return;
        } catch (e) {
            fallbackScope = blank;

            return;
        }
    }

    fallbackScope = blank;
}

/**
 * Sets one tag. An empty value removes it.
 *
 * @param {string} key - The tag name
 * @param {string|number|null} value - The tag value
 */
function setTag(key, value) {
    if (!key) {
        return;
    }

    if (value === undefined || value === null || value === '') {
        delete getScope().tags[key];

        return;
    }

    getScope().tags[key] = String(value);
}

/**
 * Sets one extra value.
 *
 * @param {string} key - The extra name
 * @param {*} value - The extra value
 */
function setExtra(key, value) {
    if (!key) {
        return;
    }

    getScope().extra[key] = value;
}

/**
 * Replaces the scoped user. Only id, email, username, and ip_address are copied.
 *
 * @param {Object|null} user - The user
 */
function setUser(user) {
    if (!user) {
        getScope().user = null;

        return;
    }

    getScope().user = {
        id: user.id ? String(user.id) : null,
        email: user.email ? String(user.email) : null,
        username: user.username ? String(user.username) : null,
        ip_address: user.ip_address ? String(user.ip_address) : null
    };
}

/**
 * Sets the fingerprint used to group the next events.
 *
 * @param {string[]|null} parts - The fingerprint parts
 */
function setFingerprint(parts) {
    var copy = [];
    var index;

    if (!parts || !parts.length) {
        getScope().fingerprint = null;

        return;
    }

    for (index = 0; index < parts.length; index += 1) {
        copy.push(String(parts[index]));
    }

    getScope().fingerprint = copy;
}

/**
 * Sets the level for the next events from this scope.
 *
 * @param {string|null} level - One of fatal, error, warning, info, debug
 */
function setLevel(level) {
    getScope().level = level || null;
}

/**
 * Adds a breadcrumb to this request.
 *
 * @param {Object} breadcrumb - The breadcrumb
 */
function addBreadcrumb(breadcrumb) {
    var entry;

    if (!breadcrumb) {
        return;
    }

    entry = {
        timestamp: breadcrumb.timestamp || Math.round(Date.now() / 1000),
        type: breadcrumb.type || 'default',
        category: breadcrumb.category || 'manual',
        level: breadcrumb.level || 'info'
    };

    if (breadcrumb.message) {
        entry.message = String(breadcrumb.message);
    }

    if (breadcrumb.data) {
        entry.data = breadcrumb.data;
    }

    getScope().breadcrumbs.push(entry);
}

/**
 * The methods handed to a withScope callback.
 *
 * @return {Object} - The scope API
 */
function scopeApi() {
    return {
        setTag: setTag,
        setExtra: setExtra,
        setUser: setUser,
        setFingerprint: setFingerprint,
        setLevel: setLevel,
        addBreadcrumb: addBreadcrumb
    };
}

/**
 * Runs a callback with a scope that is restored afterwards.
 *
 * @param {Function} callback - The callback, called with the scope API
 * @return {*} - The callback result
 */
function withScope(callback) {
    var scope = getScope();
    var snapshot = copyScope(scope);

    try {
        return callback(scopeApi());
    } finally {
        restoreScope(scope, snapshot);
    }
}

/**
 * Copies scoped values onto an event. Scoped tags override event tags.
 *
 * @param {Object} event - The event
 */
function applyScope(event) {
    var current = event;
    var active = getScope();

    if (!current) {
        return;
    }

    current.tags = current.tags || {};
    Object.keys(active.tags).forEach(function (key) {
        current.tags[key] = active.tags[key];
    });
    Object.keys(active.extra).forEach(function (key) {
        current.extra = current.extra || {};
        current.extra[key] = active.extra[key];
    });

    if (active.user) {
        current.user = current.user || {};

        if (active.user.id) {
            current.user.id = active.user.id;
        }

        if (active.user.email) {
            current.user.email = active.user.email;
        }

        if (active.user.username) {
            current.user.username = active.user.username;
        }

        if (active.user.ip_address) {
            current.user.ip_address = active.user.ip_address;
        }
    }

    if (active.fingerprint && active.fingerprint.length) {
        current.fingerprint = active.fingerprint.slice();
    }

    if (active.level) {
        current.level = active.level;
    }

    if (active.breadcrumbs.length) {
        if (!current.breadcrumbs) {
            current.breadcrumbs = { values: [] };
        }

        if (!current.breadcrumbs.values) {
            current.breadcrumbs.values = [];
        }

        current.breadcrumbs.values = current.breadcrumbs.values.concat(active.breadcrumbs);
    }
}

/**
 * Remembers the transaction that is open on this request.
 *
 * @param {Object|null} span - The root span
 */
function setActiveTrace(span) {
    var current = currentRequest();

    if (current && current.custom) {
        try {
            current.custom.sentryTrace = span;

            return;
        } catch (e) {
            fallbackTrace = span;

            return;
        }
    }

    fallbackTrace = span;
}

/**
 * Returns the transaction open on this request.
 *
 * @return {Object|null} - The root span
 */
function getActiveTrace() {
    var current = currentRequest();

    if (current && current.custom) {
        try {
            return current.custom.sentryTrace || null;
        } catch (e) {
            return fallbackTrace;
        }
    }

    return fallbackTrace;
}

/**
 * Clears the open transaction.
 */
function clearActiveTrace() {
    setActiveTrace(null);
}

module.exports = {
    getScope: getScope,
    clearScope: clearScope,
    setTag: setTag,
    setExtra: setExtra,
    setUser: setUser,
    setFingerprint: setFingerprint,
    setLevel: setLevel,
    addBreadcrumb: addBreadcrumb,
    withScope: withScope,
    applyScope: applyScope,
    setActiveTrace: setActiveTrace,
    getActiveTrace: getActiveTrace,
    clearActiveTrace: clearActiveTrace
};
