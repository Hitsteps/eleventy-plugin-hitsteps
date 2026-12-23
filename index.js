/**
 * eleventy-plugin-hitsteps — Hitsteps web analytics plugin for Eleventy.
 *
 * Injects the Hitsteps tracking loader (the same loader as the snippet from
 * Settings -> Tracking code, with automatic SPA detection) as an executable
 * <script> element into the <head> of every built HTML page through
 * Eleventy's `addTransform` API.
 *
 * Why a transform: Eleventy renders every template and then runs transforms
 * on the rendered output, so one registration covers every page without
 * touching layouts or individual templates. The transform only acts on
 * `.html` output; every other output file is returned unchanged.
 *
 * Design limits, on purpose:
 * - The only options are `siteCode` and `enabled`.
 * - No network calls at build time: the plugin only builds a static string.
 *   The tracker itself loads in the visitor's browser, exactly like the
 *   manual install.
 * - No extra tracking, cookies or storage of its own.
 * - A page that already carries a standard loader script (manual install,
 *   any site code) is left alone, so the tracker never loads twice on the
 *   same page. Plain text mentioning the URL does not suppress injection.
 */

/** Canonical Hitsteps tracker loader origin (same host as the live snippet). */
const TRACKER_BASE = 'https://hitsteps.dev/code';

/** Name this plugin registers its transform under. */
const TRANSFORM_NAME = 'hitsteps-loader';

/**
 * The supported Hitsteps tracking-code format: the site's 32-character
 * lowercase hex md5, exactly as shown in Settings -> Tracking code (the
 * code= value of the tracking snippet). Strict hex-only input can never
 * break out of the injected script string (no quotes, angle brackets,
 * whitespace or HTML-sensitive characters) and it rejects placeholders
 * such as YOUR_SITE_CODE, which would otherwise ship silently untracked.
 */
const SITE_CODE_PATTERN = /^[a-f0-9]{32}$/;

/**
 * Validate and normalize plugin options.
 *
 * @param {{ siteCode?: string, enabled?: boolean }} [options]
 * @returns {{ siteCode: string, enabled: boolean }} normalized options
 * @throws {TypeError} on missing/invalid options while enabled
 */
export function normalizeOptions(options = {}) {
  if (typeof options !== 'object' || options === null || Array.isArray(options)) {
    throw new TypeError('eleventy-plugin-hitsteps: options must be an object');
  }

  const enabled = options.enabled === undefined ? true : options.enabled;
  if (typeof enabled !== 'boolean') {
    throw new TypeError('eleventy-plugin-hitsteps: "enabled" must be a boolean');
  }

  if (!enabled) {
    // Disabled: nothing is injected, so no site code is needed.
    return { siteCode: '', enabled: false };
  }

  const siteCode = typeof options.siteCode === 'string' ? options.siteCode.trim() : '';
  if (!SITE_CODE_PATTERN.test(siteCode)) {
    throw new TypeError(
      'eleventy-plugin-hitsteps: "siteCode" is required and must be the ' +
        '32-character lowercase hex code from your Hitsteps Settings -> ' +
        'Tracking code (the code= value of the tracking snippet)',
    );
  }

  return { siteCode, enabled: true };
}

/**
 * Build the async loader JavaScript injected into every HTML page.
 *
 * Matches the current standard Hitsteps loader. Its default SPA mode detects
 * client-side navigation without counting query-only changes as page views.
 *
 * Returns the bare IIFE; the plugin wraps it in a <script> element with
 * wrapLoaderScript() so every built page gets an executable element instead
 * of page text.
 *
 * @param {string} siteCode validated site code
 * @returns {string} pure JavaScript, safe inside a <script> element
 */
export function buildLoaderScript(siteCode) {
  const { siteCode: code } = normalizeOptions({ siteCode });
  return (
    "(function(){var hstc=document.createElement('script'); hstc.src='" +
    TRACKER_BASE +
    '?code=' +
    code +
    '\';hstc.async=true;' +
    'var htssc = document.getElementsByTagName(\'script\')[0];' +
    'htssc.parentNode.insertBefore(hstc, htssc);})();'
  );
}

/**
 * The loader URL for a validated site code. Used by tests and receipts as
 * the canonical tracker URL reference.
 *
 * @param {string} siteCode validated site code
 * @returns {string} tracker URL
 */
export function buildLoaderUrl(siteCode) {
  const { siteCode: code } = normalizeOptions({ siteCode });
  return TRACKER_BASE + '?code=' + code;
}

/**
 * Wrap the loader in an executable script element.
 *
 * Injecting the bare IIFE as page text would render it as visible text and
 * never run it. Every built page and fragment gets this element instead.
 *
 * @param {string} loaderScript loader built by buildLoaderScript()
 * @returns {string} executable <script> element
 */
export function wrapLoaderScript(loaderScript) {
  // data-cfasync="false" opts the tag out of Cloudflare Rocket Loader, which
  // would otherwise defer the loader and lose visitors who leave early.
  // hasStandardLoader's <script\b[^>]*> regex still matches this tag, so
  // manual-install de-duplication keeps working.
  return '<script data-cfasync="false">' + loaderScript + '</script>';
}

/**
 * True when the HTML already carries a standard Hitsteps loader inside a
 * script element, regardless of its site code.
 *
 * Only script elements count. A page that merely mentions the tracker URL
 * as text is still injected, while a manual install (any site code) is
 * never doubled.
 *
 * @param {string} html rendered HTML output
 * @returns {boolean} true when a standard loader script is present
 */
export function hasStandardLoader(html) {
  const marker = 'hitsteps.dev/code?code=';
  const spanRe = /<script\b[^>]*>[\s\S]*?<\/script>/gi;
  for (const match of String(html).matchAll(spanRe)) {
    if (match[0].includes(marker)) return true;
  }
  return false;
}

/**
 * Insert the loader element right before </head>.
 *
 * Fragment output without </head> gets the element prepended; an inline
 * script element executes there exactly like anywhere else in the document.
 *
 * @param {string} html rendered HTML output
 * @param {string} loaderElement loader element built by wrapLoaderScript()
 * @returns {string} HTML with the loader inserted once
 */
export function injectLoader(html, loaderElement) {
  const marker = '</head>';
  const at = html.indexOf(marker);
  if (at < 0) {
    return loaderElement + html;
  }
  return html.slice(0, at) + loaderElement + html.slice(at);
}

/**
 * Eleventy plugin entry point.
 *
 * Registered with `eleventyConfig.addPlugin(hitstepsEleventyPlugin, options)`
 * in eleventy.config.js. Runs in Eleventy's second configuration stage.
 *
 * @param {import('@11ty/eleventy').UserConfig} eleventyConfig
 * @param {{ siteCode?: string, enabled?: boolean }} [options]
 */
export default function hitstepsEleventyPlugin(eleventyConfig, options = {}) {
  const normalized = normalizeOptions(options);

  if (!normalized.enabled) {
    // Disabled: register nothing. The build stays clean and fast.
    return;
  }

  const loaderElement = wrapLoaderScript(buildLoaderScript(normalized.siteCode));

  eleventyConfig.addTransform(TRANSFORM_NAME, function (content) {
    // Transforms run on every rendered template output. Only real HTML
    // pages get the loader; `permalink: false` yields outputPath === false.
    const outputPath = (this.page && this.page.outputPath) || '';
    if (!outputPath.endsWith('.html')) {
      return content;
    }
    if (typeof content !== 'string') {
      return content;
    }
    // No duplicate tracker: a standard loader script already on the page
    // (manual install with any site code, or an earlier injection) keeps
    // the page exactly as it is. Plain URL text does not count.
    if (hasStandardLoader(content)) {
      return content;
    }
    return injectLoader(content, loaderElement);
  });
}