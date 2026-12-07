// Bindings and vars from wrangler.jsonc.
export interface Env {
  /** The built PWA (Workers static assets). Typed narrowly so tests can stand one in. */
  ASSETS: { fetch(request: Request): Promise<Response> }
  /** "dev" or "production". */
  APP_ENV: string
  /** The site's own URL. Links handed to people are built from this, never from the request Host. */
  APP_URL: string
}
