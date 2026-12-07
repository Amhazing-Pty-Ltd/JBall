import { beforeEach, describe, expect, it, vi } from 'vitest'
import { requestReload, setIdle } from './update'

describe('reload on a new build', () => {
  const reload = vi.fn()
  beforeEach(() => {
    setIdle(true)
    reload.mockReset()
  })

  it('reloads at once on the menu', () => {
    requestReload(reload)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('waits for the menu during a run, then reloads once', () => {
    setIdle(false)
    requestReload(reload)
    requestReload(reload)
    expect(reload).not.toHaveBeenCalled()
    setIdle(false)
    expect(reload).not.toHaveBeenCalled()
    setIdle(true)
    expect(reload).toHaveBeenCalledTimes(1)
    setIdle(true)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('does nothing on the menu when no build is waiting', () => {
    setIdle(false)
    setIdle(true)
    expect(reload).not.toHaveBeenCalled()
  })
})
