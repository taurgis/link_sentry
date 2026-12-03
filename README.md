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
* `Sentry.init`, `captureException`, `captureMessage`, `captureEvent`, `com.sentry.beforesend`, and custom event processors keep their signatures.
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
