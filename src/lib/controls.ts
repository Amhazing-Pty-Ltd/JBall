// The direction button's settings, as data (the store glue is in ./settings.ts).

export type Side = 'left' | 'right'

export interface ControlSettings {
  /** Show the direction button when playing with a mouse (Space and right-click turn the fence as well). */
  desktopButton: boolean
  /** Which bottom corner the direction button sits in on a touch screen: right, or left where a thumb joystick would be. */
  touchSide: Side
}

export const DEFAULT_CONTROLS: ControlSettings = { desktopButton: true, touchSide: 'right' }

/** The settings read back from the store; anything odd falls back to the default. */
export function parseControls(raw: unknown): ControlSettings {
  if (typeof raw !== 'string') return { ...DEFAULT_CONTROLS }
  let v: Partial<Record<keyof ControlSettings, unknown>>
  try {
    v = JSON.parse(raw) ?? {}
  } catch {
    return { ...DEFAULT_CONTROLS }
  }
  if (typeof v !== 'object') return { ...DEFAULT_CONTROLS }
  return {
    desktopButton: typeof v.desktopButton === 'boolean' ? v.desktopButton : DEFAULT_CONTROLS.desktopButton,
    touchSide: v.touchSide === 'left' || v.touchSide === 'right' ? v.touchSide : DEFAULT_CONTROLS.touchSide,
  }
}

/** Where the direction button goes on this device, or null when it is hidden. A touch screen always has it. */
export function dirButtonSide(c: ControlSettings, touch: boolean): Side | null {
  if (touch) return c.touchSide
  return c.desktopButton ? 'right' : null
}
