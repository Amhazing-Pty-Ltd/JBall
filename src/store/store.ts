// The on-device store (TinyBase, SpellRR pattern). A MergeableStore so it can
// sync to a Worker later without a data migration; for now it persists to
// IndexedDB only.

import { createMergeableStore } from 'tinybase'
import { createIndexedDbPersister } from 'tinybase/persisters/persister-indexed-db'

export const STORE_DB_NAME = 'jball'

export const store = createMergeableStore()

let started: Promise<void> | null = null

/** Load saved scores and settings, then keep saving. Safe to call more than once. */
export function startPersistence(): Promise<void> {
  if (started) return started
  started = (async () => {
    try {
      if (typeof indexedDB === 'undefined') return
      const persister = createIndexedDbPersister(store, STORE_DB_NAME)
      await persister.startAutoLoad()
      await persister.startAutoSave()
    } catch {
      // Private windows and blocked storage: play on without saving.
    }
  })()
  return started
}
