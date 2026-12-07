# link_sentry: Storefront Reference Architecture (SFRA)

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/taurgis)

This is the repository for the link_sentry plugin. Version 7 targets SFRA 7 and SFRA 8
(`app_storefront_base`) and the current Sentry envelope ingestion API. It adds:

* Client-side error reporting through `@sentry/browser` 11
* Server-side error reporting through the Sentry envelope endpoint
* Optional library functions to log custom errors to Sentry

# Cartridge Path Considerations

The link_sentry plugin requires the app\_storefront\_base cartridge. In your cartridge path, include the cartridges in
the following order:

```
plugin_sentry:lib_sentry:app_storefront_base
```

# Getting Started

The toolchain needs Node.js 18.20.8 or newer. `sgmf-scripts` 4 does not run on Node 12, 14, or 16.
Cartridge scripts stay on the syntax this repository already used (`var`, functions, and destructuring),
which needs SFCC compatibility mode 21.2 or newer.

1. Clone this repository. (The name of the top-level folder is link_sentry.)
2. In the top-level link_sentry folder, enter the following command: `npm install`. (This command installs all of the
   package dependencies required for this plugin.)
3. In the top-level link_sentry folder, edit the paths.base property in the package.json file. This property should
   contain a relative path to the local directory containing the Storefront Reference Architecture repository. For
   example:

```
"paths": {
    "base": "../storefront-reference-architecture/cartridges/app_storefront_base/"
}
```

4. In the top-level link_sentry folder, enter the following command: `npm run compile:js`
5. In the top-level link_sentry folder, enter the following command: `npm run uploadCartridge`

For information on Getting Started with SFRA,
see [Get Started with SFRA](https://developer.salesforce.com/docs/commerce/sfra/guide/b2c-build-sfra.html).

#Metadata

## Services
To contact Sentry it is required to configure a service (without credentials). You can import a file containing the required configuration in Business Manager. The file is located here `metadata/services.xml`.

The service posts event envelopes to `POST /api/{projectId}/envelope/`. The URL, the `X-Sentry-Auth` header, and the `Content-Type: application/x-sentry-envelope` header are set in code from the DSN. The public key is not put in the URL. The service profile timeout in the import is 2000 milliseconds.

Re-import `metadata/services.xml` when upgrading from 6.x so the timeout is updated. The service id stays `Sentry`.

## Site Preferences
A few preferences are added to the `Site Preferences` system object. The file `metadata/site-preferences.xml` can be 
imported as a System Object Type in the business manager.

### Configuration of the Site Preferences

#### Public Key (DSN)
This value can be found in your project configuration in Sentry at:

`Project > SDK Setup > Client Keys (DSN)`

SaaS DSNs, regional ingest hosts (`ingest.us.sentry.io`, `ingest.de.sentry.io`, and the others), and self-hosted DSNs are accepted. Re-import `metadata/site-preferences.xml` so Business Manager uses the updated validation. A site that still has the 6.x attribute keeps the old rule, which only allowed `*.ingest.sentry.io`.

#### Project ID (Name)
This value can be found in your project configuration in Sentry at:

`Project > General Settings`

#### Cookie Tracking Enabled
You can enable or disable the adding of cookies to the Sentry events sent by the server-side code. Cookies are also omitted when Send Default PII is false.

#### Sample Rate
Fraction of events to send, from 0 to 1. `1` sends every event. An empty value sends every event, which is the 6.x behavior. The same value is passed to the browser SDK.

#### Send Default PII
When true, events include the shopper IP address and, if cookie tracking is enabled, cookies. The default is true so an existing site keeps its current events. Set it to false to match the current Sentry SDK default. Sensitive headers (`Authorization`, `Cookie`, and similar) and sensitive query parameters (`password`, `token`, and similar) are always removed, whichever way this preference is set.

#### Environment
`sentryEnvironment` is the Sentry environment. Leave it empty to keep the previous behavior: `development`, `staging`, or `production` from the instance type. The same value is passed to the browser SDK.

#### Ignore Errors
`sentryIgnoreErrors` is one pattern per line. A server event is dropped when its message or exception type contains a pattern. The browser SDK receives the same list.

#### Deny URLs
`sentryDenyUrls` is one pattern per line. The server drops an event when the request URL, the transaction name, or a stack frame filename contains a pattern. The browser drops an event when a stack frame filename contains a pattern.

#### Traces Sample Rate
`sentryTracesSampleRate` is the fraction of server transactions to send, from 0 to 1. The default is 0, so `Sentry.trace` and `Sentry.startTransaction` measure nothing until you raise it. It is separate from the error sample rate.

#### Release Health
`sentryReleaseHealth` defaults to false. When it is true, `Sentry.recordSession()` sends a healthy session and a captured exception includes a crashed session in the same envelope.

#### Browser Tunnel
`sentryTunnelEnabled` defaults to false. When it is true, the browser SDK posts to the `Sentry-Tunnel` controller on this site, and that controller forwards the envelope to the configured DSN. An envelope whose DSN is not the site DSN is refused, and bodies over 100 KB are refused. Server events still go to Sentry directly.

# Usage

## Configuration file
There is a configuration file located at `lib_sentry/config/sentry.json`.

Example:
```json
{
  "code-version": "7.0.0",
  "sentry-client": {
    "name": "sentry.javascript.sfcc",
    "version": "7.0.0"
  }
}
```

`code-version` is your storefront release. Keep it in sync with the release you create in Sentry. The server and the browser both report `projectName@code-version` when the Project ID preference is set, and `code-version` alone when it is not. `sentry-client` is the SDK name and version sent on the event and on the `X-Sentry-Auth` header. Leave those two values as shipped unless you are publishing a fork.

## Initialization

Using the default configuration (Site Preferences)

```
var Sentry = require('*/cartridge/scripts/Sentry');
Sentry.captureMessage('Hello, world!');
Sentry.captureException(new Error('Good bye'));
```

Using your own configuration, ignoring Site Preferences

```
var Sentry = require('*\/cartridge/scripts/Sentry');

Sentry.init({
   dsn: '__DSN__',
   // ...
});

Sentry.captureException(new Error('Good bye'));
```

## Hooks

### com.sentry.beforesend
Use this hook to prevent certain events from being sent to Sentry, or to make modifications to it.
```
Hook:       com.sentry.beforesend
Function:   beforeSend
Parameters: SentryEvent object

Example:

function beforeSend(sentryEvent) {
   // your logic, if this function returns null, the event is not sent.
   
   return sentryEvent;
}

module.exports = {
   beforeSend: beforeSend
};
```

Never used hooks before? Look at the documentation [here](https://developer.salesforce.com/docs/commerce/sfra/guide/b2c-customizing-sfra.html).

## Custom Processors
It is possible to hook in your own custom processors (event extenders) without having to overwrite the entire 
codebase. e.g. you could create a generic helper function to add some default processors
of your own.


```
var BasketProcessor = require('*/cartridge/scripts/processors/basketProcessor');
var Sentry = require('*/cartridge/scripts/Sentry');
Sentry.getOptions().addEventProcessor(BasketProcessor);

Sentry.captureException(new Error('Good bye'));
```

## Message level

The second argument of `captureMessage` is the level. `fatal`, `error`, `warning`, `info`, and `debug` are accepted. Anything else, including a missing argument, is sent as `info`.

```
Sentry.captureMessage('Payment declined', 'warning');
```

## Scope

Tags, extras, the user, breadcrumbs, and the fingerprint live on the current request. A cached script cannot carry them into the next request. `withScope` restores the previous values when the callback returns. The callback is synchronous.

```
Sentry.setTag('checkout_step', 'payment');
Sentry.setExtra('sku', productId);
Sentry.setUser({ id: customer.profile.customerNo });
Sentry.setFingerprint(['checkout', 'payment']);
Sentry.addBreadcrumb({
    category: 'cart',
    message: 'Added to basket',
    level: 'info'
});
Sentry.captureException(new Error('Payment failed'));

Sentry.withScope(function (scope) {
    scope.setTag('area', 'header');
    Sentry.captureMessage('Search failed', 'warning');
});
```

`Sentry.logger.info(message)` and `Sentry.captureLog(message, level)` send a Sentry log. Levels are `trace`, `debug`, `info`, `warn`, `error`, and `fatal`. Logs are explicit, so the error sample rate does not drop them. A 429 still pauses every send.

## Transactions

Wrap a controller or a service call to send a transaction. Child spans use `startChild`. Nothing is sent while `sentryTracesSampleRate` is 0.

```
Sentry.trace('Checkout-Begin', 'sfcc.controller', function (transaction) {
    var span = transaction.startChild({
        op: 'sfcc.service',
        description: 'PaymentAuthorize'
    });

    paymentService.call();
    span.finish('ok');
});
```

`Sentry.startTransaction({ name: 'Checkout-Begin', op: 'sfcc.controller' })` returns the same kind of span. Call `finish()` when the work is done. A transaction opened inside another becomes a child span.

## Release health

With `sentryReleaseHealth` enabled:

```
Sentry.recordSession();
```

That sends one session with status `exited`. A later `captureException` on the same release adds a session with status `crashed` to that error envelope. Call `recordSession` from `onRequest` only if you want a session per storefront request. Each call is its own envelope.

## What an event already contains

* Navigation breadcrumbs from the session click stream, plus any breadcrumb added with `addBreadcrumb`.
* `user` with the shopper IP when Send Default PII is on, the customer number when the shopper is logged in, and customer groups.
* `tags.site_id`, `tags.locale`, `tags.code_version`, and `tags.instance_type`.
* `contexts.runtime` (`name: SFCC`), `contexts.app`, and `contexts.sfcc` (site, locale, instance type, code version).
* `server_name` from the request host.
* Stack frames. A filename that contains `cartridge/` is `in_app`.

`com.sentry.beforesend` still runs. Return `null` to drop that event.

## Not included

These Sentry features are not built here.

* Browser session replay and the user-feedback widget. Both record the page and need their own quota and a privacy review. Replay stays out of the bundle.
* Browser performance tracing. Server transactions cover controllers and service calls. The browser tracing integration would ship in every storefront page.
* Source context (the lines of code around a frame). Reading cartridge files on a request is a quota cost and is not available for every script.
* Attachments and client reports. A storefront request has no natural file to attach, and client reports are SDK telemetry rather than something a merchant looks up.
* Automatic instrumentation of every `LocalServiceRegistry` call. Call `Sentry.trace` around the service you care about.

# SCAPI examples

`plugin_sentry_demo` is an example cartridge. It is not part of the storefront path above. Add it only on a sandbox where you want the two samples. Take it off a production path: the custom API is a public shopper endpoint, and the hook sends an event for two demo product ids.

Both samples call `*/cartridge/scripts/Sentry`, so `lib_sentry` has to be on the same site path. The `sentryConfig` cache is declared in `lib_sentry`. Building an event also loads `scripts/util/collections` from `app_storefront_base`, which is why that cartridge stays on the path. The DSN stays the `sentryDSN` site preference. Import `metadata/services.xml` so the `Sentry` service exists, and import `metadata/site-preferences.xml` so Business Manager accepts the DSN. Nothing in the sample hardcodes a DSN.

Register the cartridge in Business Manager the same way as any other cartridge: Administration > Sites > Manage Sites > the site > Settings, and put the name in Cartridges. Shopper requests use that site's path. A shopper custom API whose cartridge is missing from the path answers 404.

```
plugin_sentry_demo:lib_sentry:app_storefront_base
```

A site that already has the storefront plugin keeps that order, with the demo first:

```
plugin_sentry_demo:plugin_sentry:lib_sentry:app_storefront_base
```

Activate the code version after you upload. Custom API registration runs when the version is activated.

## Which sample to use

Use the custom API when the behavior is a new endpoint. The script owns the HTTP response through `RESTResponseMgr`. Use the hook when the endpoint already exists (Shopper Products, Shopper Baskets, and the other system APIs) and you only want to report what that call did. A hook does not replace the system implementation unless it returns a value.

## Custom API

The sample is a shopper API named `sentry-demo`. The files follow the [Custom APIs](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/custom-apis.html) layout. The directory name is the API name. `api.json`, `schema.yaml`, and `script.js` sit in that directory. The implementation name in `api.json` has no `.js`.

```
cartridges/plugin_sentry_demo/cartridge/rest-apis/sentry-demo/api.json
cartridges/plugin_sentry_demo/cartridge/rest-apis/sentry-demo/schema.yaml
cartridges/plugin_sentry_demo/cartridge/rest-apis/sentry-demo/script.js
```

`schema.yaml` is OAS 3.0. `info.version` `1.0.0` is `v1` in the URL. Each operation has an `operationId`, and the script exports a function of that name with `public` set to true.

This API is a shopper API, so the contract uses the `ShopperToken` scheme and exactly one custom scope, `c_sentry_demo`. `siteId` is a required query parameter of type string with `minLength` 1. The caller gets the token from Shopper Login (SLAS) and sends `Authorization: Bearer`. Give the SLAS client the `c_sentry_demo` scope. An admin API would use `AmOAuth2` instead, would omit `siteId`, and would be registered by putting the cartridge on the Business Manager site path. A shopper token is not valid for that admin call. See [Authentication and Authorization](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/custom-api-authentication.html).

```
GET /custom/sentry-demo/v1/organizations/{organizationId}/messages?siteId={siteId}&c_note={note}
GET /custom/sentry-demo/v1/organizations/{organizationId}/failures?siteId={siteId}
```

`captureDemoMessage` calls `Sentry.captureMessage(..., 'info')` and renders `RESTResponseMgr.createSuccess(...).render()`. The body is JSON:

```json
{ "captured": true, "level": "info", "eventId": "<32 hex characters>" }
```

`eventId` is null when the event was not sent (no DSN, sample rate, or a paused send). `c_note`, when present, is an extra. Do not put a token, a password, or an email in it. The sample keeps at most 120 characters.

`captureDemoFailure` throws, catches, calls `Sentry.captureException`, and renders `RESTResponseMgr.createError(500, "sentry-demo-failure", "Sentry demo failure", "...").render()`. That is the [RESTResponseMgr](https://developer.salesforce.com/docs/commerce/b2c-commerce/references/b2c-script-api/dw.system.RESTResponseMgr.html) error shape. The HTTP status is 500 and the content type is `application/problem+json`. A relative type is expanded to the custom-errors namespace:

```json
{
  "type": "https://api.commercecloud.salesforce.com/documentation/error/v1/custom-errors/sentry-demo-failure",
  "title": "Sentry demo failure",
  "detail": "The demo endpoint caught an exception and reported it to Sentry."
}
```

The catch is deliberate. An exception that leaves the script counts toward the custom API circuit breaker.

The message event in Sentry has level `info` and message `Custom API sentry-demo message`. The failure is an exception event whose value is `Sentry demo custom API failed`, level `error`. Both carry tags `scapi.api=sentry-demo` and `scapi.operation` (`captureDemoMessage` or `captureDemoFailure`), plus the tags the SDK already sets (`site_id`, `locale`, `code_version`, `instance_type`). `extra.request` is `{ method, path, siteId, scapi }`. The path has no query string. The sample does not copy headers, cookies, or the remote address. The SDK still attaches its own request, with `Authorization`, `Cookie`, and query parameters such as `token` removed.

## Hook on Shopper Products

The hook is `dw.ocapi.shop.product.beforeGET`, registered in `cartridge/scripts/hooks.json`. The cartridge `package.json` points at that file with `"hooks": "./cartridge/scripts/hooks.json"`. The script path is relative to `hooks.json`. The exported function is `beforeGET`, the last segment of the hook name. The method is documented under [Hook Method Details](https://developer.salesforce.com/docs/commerce/commerce-api/guide/hook-method-details.html) for `GET /products/{id}`.

`beforePOST` on Shopper Baskets is no longer called. The replacement is `dw.ocapi.shop.basket.beforePOST_v2`. This sample uses the product `beforeGET` because a returned error status is the documented way to stop a read, and the function name has no version suffix.

The hook wraps the demo logic in `try`/`catch`. On `sentry-demo-error` it captures the exception with `Sentry.captureException`, then returns `new Status(Status.ERROR, 'SENTRY_DEMO', 'Product hook failed')` and `addDetail('productId', productId)`. [Extensibility via Hooks](https://developer.salesforce.com/docs/commerce/b2c-commerce/guide/extensibility_via_hooks.html) says a `Status.ERROR` stops processing, rolls the transaction back, and answers HTTP 400 with an RFC 9457 problem. The body carries the extension point, the status code, the message, and the details:

```json
{
  "title": "Hook Status",
  "type": "https://api.commercecloud.salesforce.com/documentation/error/v1/errors/hook-status",
  "detail": "An error occurred in ExtensionPoint 'dw.ocapi.shop.product.beforeGET'.",
  "extensionPoint": "dw.ocapi.shop.product.beforeGET",
  "statusCode": "SENTRY_DEMO",
  "statusMessage": "Product hook failed",
  "statusDetails": { "productId": "sentry-demo-error" }
}
```

On `sentry-demo-ok` it captures `Shopper product beforeGET completed` at level `info` and returns nothing. A shopper hook that returns any value, including `Status.OK`, skips the system implementation and later hooks. Returning nothing is what lets `GET /products/{id}` continue. `sentry-demo-ok` is not a catalog product, so the system then answers its usual not-found fault. A real product id is ignored: the hook does not call Sentry and does not return a status, so the product document is unchanged.

The exception event has the same safe `extra.request` as the custom API, `extra.productId`, and tags `scapi.hook=dw.ocapi.shop.product.beforeGET` and `scapi.resource=product`. An exception that is not caught would be HTTP 500 `hook-internal-server-error` and would not be one of these events. The sample catches it and reports `Status.ERROR` instead.

API hook execution has to be on for the site: Administration > Global Preferences > Feature Switches > Enable Salesforce Commerce API hook execution.

# Migration to 7.0.0

7.0.0 changes the ingestion protocol. Installs that already have the `Sentry` service and the three original site preferences keep working after a code deploy, with the behavior below. Re-import the metadata when you want the new preferences and the wider DSN check.

## What changes for every install

* Server events go to `POST /api/{projectId}/envelope/` instead of the deprecated `POST /api/{projectId}/store/`. Self-hosted Sentry older than 20.6 does not accept envelopes.
* The `X-Sentry-Auth` header is `Sentry sentry_version=7, sentry_client=sentry.javascript.sfcc/7.0.0, sentry_key={publicKey}`. The old header had a space after `sentry_key=` and sent the deprecated `sentry_timestamp`. Clock drift is now the envelope `sent_at` field.
* The SDK name on events changes from `SFRA/6.2.0` to `sentry.javascript.sfcc/7.0.0`.
* The event id is generated in the cartridge. The envelope endpoint often answers `{}`, and that id is the one stored for `getLastEventID`.
* Exception messages are the error message only. The stack is `exception.values[].stacktrace.frames`, oldest call first. A stack that cannot be parsed is kept on `extra.stack`.
* `captureMessage` builds a real message event (`message.formatted`) and runs event processors and `com.sentry.beforesend`. In 6.x the message path skipped both, and the event was empty because the model required an error object.
* Generated event ids are 32 hexadecimal characters. A dashed UUID has the dashes removed. The 26-character ids from `UUIDUtils.createUUID()` are folded into 32 hex characters, because dropping the letters outside `0-9a-f` would leave a short id padded with zeros. Sentry rejects an id that is not 32 hex characters.
* The browser release matches the server release (`projectName@code-version`). 6.x sent only `code-version` from the browser.
* `@sentry/tracing` is removed. Browser tracing now lives in `@sentry/browser` and is not turned on.
* Authorization headers, cookies-as-headers, and query parameters such as `password` and `token` are no longer included in the event.

## What stays the same unless you change it

* Sample rate defaults to 1 (send every event) when `sentrySampleRate` is missing.
* Send Default PII defaults to true when `sentrySendDefaultPii` is missing, so the shopper IP is still sent.
* Cookie tracking still follows `sentryCookiesEnabled`. Cookies are skipped when Send Default PII is false.
* `user.customer_groups` and `user.basket_products` are still set. The same values are also copied to `user.data`, which is the field Sentry stores for custom user data.
* `Sentry.init`, `captureException`, `captureMessage`, `captureEvent`, `com.sentry.beforesend`, and custom event processors keep their signatures. `captureMessage` accepts an optional level and still defaults to `info`.
* Events now also carry `tags.code_version`, `tags.instance_type`, and `contexts.sfcc`. `sentryEnvironment`, when set, replaces the instance-type environment. The new preferences default to empty, `0`, or false, so transactions, sessions, and the browser tunnel stay off until you turn them on.
* The service id remains `Sentry`.

## Node and the storefront build

* Build and test with Node.js 18.20.8 or newer. The CI matrix is Node 18, 20, and 22.
* `sgmf-scripts` is 4.0.0 (webpack 5). `paths.base` is still an object.
* The browser bundle no longer targets Internet Explorer.

# NPM scripts

Use the provided NPM scripts to compile and upload changes to your sandbox.

## Compiling your application

* `npm run compile:js` - Compiles all js files and aggregates them.

**Note:** The plugin cartridge must be compiled after compiling storefront-reference-architecture (SFRA base) cartridge.

## Linting your code

`npm run lint` - Execute linting for all JavaScript and SCSS files in the project.

## Watching for changes and uploading

`npm run watch` - Watches everything and recompiles (if necessary) and uploads to the sandbox. Requires a valid dw.json
file at the root that is configured for the sandbox to upload.

# Support

If you find this useful, you can buy me a coffee.

[![Buy Me a Coffee](https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png)](https://buymeacoffee.com/taurgis)
