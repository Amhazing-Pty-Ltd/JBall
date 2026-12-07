// Jumbuck Worker: static assets serve the PWA; this handles the few requests
// that need code.
//
//   /api/health   what this server is (uptime target)
//   /robots.txt   dev: keep out; production: welcome
//   everything else on dev: the asset, plus X-Robots-Tag: noindex
//
// The game itself never needs the server: it plays offline on the device.
// Keep this module to its default export (worker/entry.test.ts).

import { routeRequest } from './routes'
import type { Env } from './env'

export default {
  fetch: (request: Request, env: Env): Promise<Response> => routeRequest(request, env),
} satisfies ExportedHandler<Env>
