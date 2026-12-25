# eleventy-plugin-hitsteps

See who is on your site right now, where they came from and which pages they open. Click heatmaps show you what gets their attention.

Hitsteps web analytics for [Eleventy](https://www.11ty.dev). Adds the Hitsteps
tracker to every HTML page of your static site with your Hitsteps site code —
one option, no build-time network calls.

![Hitsteps live visitors and visitor journey, example data](https://raw.githubusercontent.com/Hitsteps/eleventy-plugin-hitsteps/main/docs/images/live-visitors.png)

![Hitsteps click heatmap on a page, example data](https://raw.githubusercontent.com/Hitsteps/eleventy-plugin-hitsteps/main/docs/images/click-heatmap.png)

See each step for Eleventy, including how to check your first visit, in the [Eleventy install guide](https://www.hitsteps.com/plugin/?type=eleventy).

New to Hitsteps? [Create your account](https://www.hitsteps.com/register.php?utm_source=eleventy&utm_medium=plugin&utm_campaign=eleventy_plugin),
choose a plan and confirm a card to start your 7-day trial, then add your
website and copy its tracking code from **Settings → Tracking code**.
Billing starts after the trial unless you cancel before it ends.

## Install

Install from npm in your Eleventy project:

```sh
npm install eleventy-plugin-hitsteps
```

Then add the plugin to your Eleventy config. The package is pure ESM; both
examples below are the tested forms.

**ESM** (`eleventy.config.js` with `"type": "module"`, or `eleventy.config.mjs`):

```js
import hitsteps from 'eleventy-plugin-hitsteps';

export default function (eleventyConfig) {
  eleventyConfig.addPlugin(hitsteps, {
    siteCode: 'PASTE-YOUR-32-CHAR-HEX-CODE',
  });
}
```

**CommonJS** (`.eleventy.js`; needs Node.js 20.19 or newer, which supports
`require()` of ES modules):

```js
const hitsteps = require('eleventy-plugin-hitsteps').default;

module.exports = function (eleventyConfig) {
  eleventyConfig.addPlugin(hitsteps, {
    siteCode: 'PASTE-YOUR-32-CHAR-HEX-CODE',
  });
};
```

The placeholder above is rejected on purpose: your site code is the
32-character lowercase hex value (the `code=` parameter) of the tracking
snippet under **Settings → Tracking code**. Anything else fails the build
with a clear error instead of shipping silently untracked.

If a page already carries a standard Hitsteps loader script (a manual
install, with any site code), the plugin leaves that page alone instead of
adding a second tracker. Prefer one install method per site: remove manual
loaders from your templates when you enable the plugin.

## Verify your first visit

1. Rebuild with your normal Eleventy build command (for example,
   `npx @11ty/eleventy`) and deploy the updated output.
2. Open a deployed page and check its source for one executable Hitsteps
   loader script. Loading the script alone does not confirm a visit.
3. Visit the deployed site in a browser. If your account is awaiting trial
   confirmation, check **Settings → Tracking code** for **First visit recorded**
   within seven days of signup. If the seven days have elapsed, activate your
   trial and check a fresh visit in the dashboard. If you already have dashboard
   access, check your visit there.

## Options

| Option     | Type    | Default | Description                                                                 |
| ---------- | ------- | ------- | --------------------------------------------------------------------------- |
| `siteCode` | string  | —       | Required while enabled. Your Hitsteps site code: 32-character lowercase hex from **Settings → Tracking code**. |
| `enabled`  | boolean | `true`  | Set to `false` to pause tracking without removing the plugin.                |

## Behavior

- Exactly one executable loader script per built HTML page, inserted before `</head>`.
- Fragment output without `</head>` gets the loader script prepended.
- Non-HTML output files (feeds, text pages, assets) are never touched.
- Pages that already carry a standard Hitsteps loader script (any site code) keep exactly one tracker. Mentioning the tracker URL as plain text does not suppress injection.
- `enabled: false` injects nothing; the build stays green.
- A missing or malformed `siteCode` fails the build with a clear error, so a
  misconfigured site never ships silently untracked.
- No build-time network calls. The tracker loads in the visitor's browser,
  exactly like the manual install.

## Remove

1. Delete the `addPlugin` entry (and its `import`/`require` line) from
   `eleventy.config.js`.
2. Run `npm uninstall eleventy-plugin-hitsteps`.
3. Rebuild. Built pages no longer carry the plugin's loader; a manual loader
   you added yourself stays under your control.

## Requirements

- Node.js 20 or newer (20.19 or newer for the CommonJS example above)
- Eleventy 3.x (tested with 3.1.8; the transform API used here is unchanged
  since Eleventy 2.0)

## License

MIT