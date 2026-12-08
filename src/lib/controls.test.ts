import { describe, expect, it } from 'vitest'
import { DEFAULT_CONTROLS, dirButtonSide, parseControls } from './controls'

describe('direction button settings', () => {
  it('default to showing it, bottom right', () => {
    expect(parseControls(undefined)).toEqual(DEFAULT_CONTROLS)
    expect(DEFAULT_CONTROLS).toEqual({ desktopButton: true, touchSide: 'right' })
  })

  it('read back what was saved, and fall back on anything odd', () => {
    expect(parseControls(JSON.stringify({ desktopButton: false, touchSide: 'left' }))).toEqual({ desktopButton: false, touchSide: 'left' })
    expect(parseControls('nope')).toEqual(DEFAULT_CONTROLS)
    expect(parseControls(JSON.stringify({ desktopButton: 'no', touchSide: 'middle' }))).toEqual(DEFAULT_CONTROLS)
  })

  it('put the button where the device wants it: a touch screen always has one, a mouse may hide it', () => {
    expect(dirButtonSide({ desktopButton: true, touchSide: 'left' }, true)).toBe('left')
    expect(dirButtonSide({ desktopButton: false, touchSide: 'right' }, true)).toBe('right')
    expect(dirButtonSide({ desktopButton: true, touchSide: 'left' }, false)).toBe('right')
    expect(dirButtonSide({ desktopButton: false, touchSide: 'left' }, false)).toBeNull()
  })
})
