import { init } from '@sentry/browser';

/**
 * Determine the instance type of the current Salesforce Commerce Cloud B2C environment.
 *
 * @return {string} The instance type as a string
 */
function determineInstanceType() {
    const instanceCode = $('meta[name=sentry-instance]').attr('content');
    const instanceMapping = {
        0: 'development',
        1: 'staging',
        2: 'production'
    };

    if (instanceCode && Object.prototype.hasOwnProperty.call(instanceMapping, instanceCode)) {
        return instanceMapping[instanceCode];
    }

    return 'unknown';
}

/**
 * Reads the release shared with the server SDK.
 * sentry-version is the previous meta name and still carries the same value.
 *
 * @return {string|undefined} The release
 */
function readRelease() {
    return $('meta[name=sentry-release]').attr('content')
        || $('meta[name=sentry-version]').attr('content');
}

/**
 * Reads one meta tag.
 *
 * @param {string} name - The meta name
 * @return {string} The content, or an empty string
 */
function readMeta(name) {
    return $('meta[name="' + name + '"]').attr('content') || '';
}

/**
 * Splits a pipe-separated meta value.
 *
 * @param {string} name - The meta name
 * @return {string[]} The patterns
 */
function readList(name) {
    const value = readMeta(name);

    if (!value) {
        return [];
    }

    return value.split('|').map((item) => item.trim()).filter(Boolean);
}

/**
 * Initializes Sentry.
 */
function initSentry() {
    const DSN = $('meta[name=sentry-dsn]').attr('content');
    const sampleRateValue = $('meta[name=sentry-sample-rate]').attr('content');
    const sampleRate = parseFloat(sampleRateValue);
    const environment = readMeta('sentry-environment');
    const tunnel = readMeta('sentry-tunnel');
    const ignoreErrors = readList('sentry-ignore-errors');
    const denyUrls = readList('sentry-deny-urls');
    const options = {
        dsn: DSN,
        release: readRelease(),
        environment: environment || determineInstanceType()
    };

    if (sampleRateValue && !Number.isNaN(sampleRate)) {
        options.sampleRate = sampleRate;
    }

    if (tunnel) {
        options.tunnel = tunnel;
    }

    if (ignoreErrors.length) {
        options.ignoreErrors = ignoreErrors;
    }

    if (denyUrls.length) {
        options.denyUrls = denyUrls;
    }

    init(options);
}

export { initSentry as init };
