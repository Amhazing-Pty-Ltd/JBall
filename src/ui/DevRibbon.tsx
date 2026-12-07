import type { ReactElement } from 'react'
import { APP_VERSION } from '../../shared/version'
import { BUILD_SHORT, isDevSite } from '../lib/env'

// A red frame and "DEV" tab over the whole viewport on the dev deployment only
// (SpellRR's pattern), so nobody mistakes it for production. Never interactive.
export function DevRibbon(): ReactElement | null {
  if (!isDevSite()) return null
  return (
    <div className="dev-ribbon" aria-hidden>
      <span>DEV · v{APP_VERSION} · {BUILD_SHORT}</span>
    </div>
  )
}
