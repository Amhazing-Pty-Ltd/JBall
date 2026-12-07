// Build stamp and environment detection (same shape as SpellRR's lib/env).

export const BUILD_SHA: string = __BUILD_SHA__
export const BUILD_DATE: string = __BUILD_DATE__

/** Short form for the footer: 7 characters of a real sha, or 'local'. */
export const BUILD_SHORT: string = /^[0-9a-f]{40}$/.test(BUILD_SHA) ? BUILD_SHA.slice(0, 7) : BUILD_SHA

/** True on the review deployment (jumbuck-dev.amhazinggames.com) and on localhost. */
export function isDevSite(): boolean {
  const host = typeof location === 'undefined' ? '' : location.hostname
  return host.includes('-dev.') || host === 'localhost' || host === '127.0.0.1'
}
