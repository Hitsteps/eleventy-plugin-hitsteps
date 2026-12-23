# Changelog

All notable changes to this project are documented in this file.

## 0.1.1 - 2026-12-23

- Added the Cloudflare Rocket Loader opt-out (`data-cfasync="false"`) to the Hitsteps tracking tag.

## 0.1.0 - 2026-12-20

- Initial release of the Hitsteps web analytics plugin for Eleventy.
- Adds the Hitsteps tracking loader (SPA-aware, the same loader as the manual
  snippet) to the `<head>` of every built HTML page through Eleventy's
  transform API; pages that already carry a standard loader are left alone,
  so the tracker never loads twice.
- Options: `siteCode` (required while enabled; the 32-character lowercase hex
  code from Settings -> Tracking code) and `enabled` (default `true`).
- No build-time network calls; zero runtime dependencies.
- Verified against Eleventy 3.1.8 on Node.js 24: static and template pages,
  a manual-install page (no double tracking), `enabled: false`, invalid
  `siteCode` and uninstall cases.