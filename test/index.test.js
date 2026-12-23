/**
 * Unit tests for eleventy-plugin-hitsteps (node --test).
 * Synthetic inputs only: every site code here is invented, format-valid
 * 32-char lowercase hex data. No real keys, no network access anywhere.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

import hitsteps, {
  normalizeOptions,
  buildLoaderScript,
  buildLoaderUrl,
  wrapLoaderScript,
  hasStandardLoader,
  injectLoader,
} from '../index.js';

// Invented, format-valid codes (32-char lowercase hex). Never real keys.
const CODE = 'deadbeefdeadbeefdeadbeefdeadbeef';
const OTHER_CODE = 'cafebabecafebabecafebabecafebabe';
const TRACKER_URL = 'https://hitsteps.dev/code?code=' + CODE;
const README_PLACEHOLDER = 'YOUR_SITE_CODE';

function stubConfig() {
  const transforms = [];
  return {
    transforms,
    addTransform(name, fn) {
      transforms.push({ name, fn });
    },
  };
}

function runTransform(entry, html, outputPath) {
  return entry.fn.call({ page: { outputPath } }, html);
}

const FULL_HTML =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>t</title></head><body><p>hi</p></body></html>';

// --- options validation ---------------------------------------------------

test('normalizeOptions keeps a valid 32-hex code and defaults enabled to true', () => {
  assert.deepEqual(normalizeOptions({ siteCode: CODE }), { siteCode: CODE, enabled: true });
});

test('normalizeOptions trims surrounding whitespace from the code', () => {
  assert.equal(normalizeOptions({ siteCode: '  ' + CODE + ' ' }).siteCode, CODE);
});

test('normalizeOptions throws when the code is missing while enabled', () => {
  assert.throws(() => normalizeOptions({}), TypeError);
  assert.throws(() => normalizeOptions(), TypeError);
});

test('normalizeOptions rejects the README placeholder', () => {
  assert.throws(() => normalizeOptions({ siteCode: README_PLACEHOLDER }), TypeError);
});

test('normalizeOptions rejects codes outside the 32-char lowercase hex format', () => {
  const bad = [
    'proof23190code', // old loose-format test code
    CODE.toUpperCase(), // uppercase hex is not the snippet format
    CODE.slice(0, 31), // one char short
    CODE + '0', // one char long
    'deadbeef deadbeefdeadbeefdeadbeef', // whitespace inside
    'g' + CODE.slice(1), // non-hex letter
  ];
  for (const value of bad) {
    assert.throws(() => normalizeOptions({ siteCode: value }), TypeError, value);
  }
  // The exact format boundary is accepted.
  assert.doesNotThrow(() => normalizeOptions({ siteCode: '0123456789abcdef0123456789abcdef' }));
});

test('normalizeOptions throws on HTML-unsafe characters (injection safety)', () => {
  for (const bad of ['bad code!', '<script>', "q'uote", 'a"b', 'a\\b', 'a\nb', 'a>b']) {
    assert.throws(() => normalizeOptions({ siteCode: bad }), TypeError, bad);
  }
});

test('normalizeOptions returns an inert shape for enabled: false without a code', () => {
  assert.deepEqual(normalizeOptions({ enabled: false }), { siteCode: '', enabled: false });
});

test('normalizeOptions throws when enabled is not a boolean', () => {
  assert.throws(() => normalizeOptions({ enabled: 'yes', siteCode: CODE }), TypeError);
  assert.throws(() => normalizeOptions({ enabled: 1, siteCode: CODE }), TypeError);
});

test('normalizeOptions throws on non-object options', () => {
  assert.throws(() => normalizeOptions([]), TypeError);
  assert.throws(() => normalizeOptions(null), TypeError);
  assert.throws(() => normalizeOptions('string'), TypeError);
});

// --- loader payload ---------------------------------------------------------

test('buildLoaderScript matches the official loader shape', () => {
  const script = buildLoaderScript(CODE);
  assert.ok(script.startsWith('(function(){'));
  assert.ok(script.endsWith('})();'));
  assert.ok(script.includes("hstc.src='" + TRACKER_URL + "'"));
  assert.ok(script.includes('hstc.async=true'));
  assert.ok(script.includes('htssc.parentNode.insertBefore(hstc, htssc)'));
  assert.ok(!script.includes('\n'), 'loader must stay a single line');
});

test('wrapLoaderScript makes the loader an executable script element', () => {
  const element = wrapLoaderScript(buildLoaderScript(CODE));
  // The element carries the Cloudflare Rocket Loader opt-out.
  assert.ok(element.startsWith('<script data-cfasync="false">'));
  assert.ok(element.endsWith('</script>'));
  assert.ok(element.includes("hstc.src='" + TRACKER_URL + "'"));
  assert.ok(element.includes('hstc.async=true'));
});

test('buildLoaderUrl returns the tracker URL with the validated code', () => {
  assert.equal(buildLoaderUrl(CODE), TRACKER_URL);
  assert.throws(() => buildLoaderUrl('bad code!'), TypeError);
});

// --- injection --------------------------------------------------------------

test('injectLoader inserts the loader element before </head> exactly once', () => {
  const out = injectLoader(FULL_HTML, 'LOADER');
  assert.equal((out.match(/LOADER/g) || []).length, 1);
  assert.ok(out.indexOf('LOADER') < out.indexOf('</head>'));
  assert.ok(out.startsWith('<!doctype html>'));
  assert.ok(out.includes('<body><p>hi</p></body>'));
});

test('injectLoader prepends when the output has no </head>', () => {
  const fragment = '<p>fragment</p>';
  assert.equal(injectLoader(fragment, 'LOADER'), 'LOADER' + fragment);
});

// --- duplicate detection ----------------------------------------------------

test('hasStandardLoader sees loader scripts, never plain URL text', () => {
  // URL as ordinary text: must NOT count.
  assert.equal(hasStandardLoader('<p>See https://hitsteps.dev/code?code=' + CODE + '</p>'), false);
  assert.equal(hasStandardLoader(FULL_HTML), false);
  // Standard inline loader with a DIFFERENT code: must count.
  const inline =
    "<script>(function(){var hstc=document.createElement('script'); hstc.src='https://hitsteps.dev/code?code=" +
    OTHER_CODE +
    "';hstc.async=true;var htssc = document.getElementsByTagName('script')[0];htssc.parentNode.insertBefore(hstc, htssc);})();</script>";
  assert.equal(hasStandardLoader(FULL_HTML.replace('</head>', inline + '</head>')), true);
  // Loader referenced via src attribute: must count.
  assert.equal(
    hasStandardLoader("<script src='https://hitsteps.dev/code?code=" + OTHER_CODE + "'></script>"),
    true,
  );
  // This plugin's own output: must count (idempotence).
  assert.equal(hasStandardLoader(wrapLoaderScript(buildLoaderScript(CODE))), true);
});

// --- plugin registration ----------------------------------------------------

test('plugin registers exactly one transform named hitsteps-loader while enabled', () => {
  const cfg = stubConfig();
  hitsteps(cfg, { siteCode: CODE });
  assert.equal(cfg.transforms.length, 1);
  assert.equal(cfg.transforms[0].name, 'hitsteps-loader');
});

test('plugin registers nothing when disabled', () => {
  const cfg = stubConfig();
  hitsteps(cfg, { enabled: false });
  assert.equal(cfg.transforms.length, 0);
});

test('plugin throws before registering anything on invalid config', () => {
  const cfg = stubConfig();
  assert.throws(() => hitsteps(cfg, { siteCode: 'bad code!' }), TypeError);
  assert.throws(() => hitsteps(cfg, { siteCode: README_PLACEHOLDER }), TypeError);
  assert.equal(cfg.transforms.length, 0);
});

// --- transform behavior ------------------------------------------------------

test('transform injects exactly one executable loader script into an HTML page', () => {
  const cfg = stubConfig();
  hitsteps(cfg, { siteCode: CODE });
  const out = runTransform(cfg.transforms[0], FULL_HTML, '/site/index.html');
  const scripts = out.match(/<script\b[^>]*>[\s\S]*?<\/script>/g) || [];
  assert.equal(scripts.length, 1, 'exactly one script element');
  assert.ok(scripts[0].includes(TRACKER_URL));
  assert.ok(scripts[0].includes('hstc.async=true'));
  const headEnd = out.indexOf('</head>');
  assert.ok(out.indexOf('<script data-cfasync="false">') < headEnd, 'loader script must sit inside <head>');
  assert.ok(out.startsWith('<!doctype html>'));
});

test('transform prepends an executable loader script to fragments', () => {
  const cfg = stubConfig();
  hitsteps(cfg, { siteCode: CODE });
  const out = runTransform(cfg.transforms[0], '<p>fragment</p>', '/site/fragment.html');
  assert.ok(out.startsWith('<script data-cfasync="false">'), 'fragment gets the script element first');
  assert.ok(out.endsWith('<p>fragment</p>'));
  assert.equal(hasStandardLoader(out), true);
});

test('transform injects even when the page mentions the tracker URL as text', () => {
  const cfg = stubConfig();
  hitsteps(cfg, { siteCode: CODE });
  const withText = FULL_HTML.replace(
    '</body>',
    '<p>Docs: https://hitsteps.dev/code?code=' + CODE + '</p></body>',
  );
  const out = runTransform(cfg.transforms[0], withText, '/site/docs.html');
  const scripts = out.match(/<script\b[^>]*>[\s\S]*?<\/script>/g) || [];
  assert.equal(scripts.length, 1, 'URL text must not suppress injection');
  assert.ok(out.includes('<p>Docs: https://hitsteps.dev/code?code=' + CODE + '</p>'));
});

test('transform leaves a manual loader with a different code alone', () => {
  const cfg = stubConfig();
  hitsteps(cfg, { siteCode: CODE });
  const manualUrl = 'https://hitsteps.dev/code?code=' + OTHER_CODE;
  const manual = FULL_HTML.replace(
    '</head>',
    "<script>(function(){var hstc=document.createElement('script'); hstc.src='" +
      manualUrl +
      "';hstc.async=true;var htssc = document.getElementsByTagName('script')[0];htssc.parentNode.insertBefore(hstc, htssc);})();</script></head>",
  );
  assert.equal(runTransform(cfg.transforms[0], manual, '/site/manual.html'), manual);
});

test('transform does not stack a loader on repeated application', () => {
  const cfg = stubConfig();
  hitsteps(cfg, { siteCode: CODE });
  const entry = cfg.transforms[0];
  const once = runTransform(entry, FULL_HTML, '/site/index.html');
  const twice = runTransform(entry, once, '/site/index.html');
  assert.equal(twice, once);
  const scripts = twice.match(/<script\b[^>]*>[\s\S]*?<\/script>/g) || [];
  assert.equal(scripts.length, 1);
});

test('transform returns non-HTML output unchanged, byte for byte', () => {
  const cfg = stubConfig();
  hitsteps(cfg, { siteCode: CODE });
  const entry = cfg.transforms[0];
  const text = 'plain text output\n';
  assert.equal(runTransform(entry, text, '/site/notes.txt'), text);
  assert.equal(runTransform(entry, '<svg></svg>', '/site/icon.svg'), '<svg></svg>');
  // permalink: false yields outputPath === false.
  assert.equal(runTransform(entry, FULL_HTML, false), FULL_HTML);
  assert.equal(runTransform(entry, FULL_HTML, undefined), FULL_HTML);
});

// --- documented CommonJS interop ---------------------------------------------

test('CommonJS require interop exposes the plugin as .default', () => {
  // The README's CommonJS example uses require('eleventy-plugin-hitsteps')
  // .default because requiring an ES module yields the namespace object.
  const require = createRequire(import.meta.url);
  const ns = require('../index.js');
  assert.equal(typeof ns.default, 'function');
  const cfg = stubConfig();
  ns.default(cfg, { siteCode: CODE });
  assert.equal(cfg.transforms.length, 1);
  const out = runTransform(cfg.transforms[0], FULL_HTML, '/site/index.html');
  assert.ok(out.includes(TRACKER_URL));
});