// A new build's service worker takes over the page (skipWaiting, clientsClaim)
// and the page then reloads to run it. A reload mid-run would end the run, and
// one straight after game over could beat the best-score save to IndexedDB,
// so it waits until the player is back on the menu.

let idle = true
let pending: (() => void) | null = null

/** Called by the service worker registration when a new build has taken over. */
export function requestReload(reload: () => void): void {
  if (idle) reload()
  else pending = reload
}

/** The app says whether a reload is safe now (true only on the menu). */
export function setIdle(value: boolean): void {
  idle = value
  if (idle && pending) {
    const reload = pending
    pending = null
    reload()
  }
}
