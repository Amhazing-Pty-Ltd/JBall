// Settings kept on the device: sound, and the direction button. Each is one
// JSON value in the TinyBase store, read back through a parser that falls
// back to the defaults field by field.

import { useEffect, useState } from 'react'
import { useValue } from 'tinybase/ui-react'
import { parseSound, type SoundSettings } from '../sound/sounds'
import { store } from '../store/store'
import { parseControls, type ControlSettings } from './controls'

export const soundSettings = (): SoundSettings => parseSound(store.getValue('sound'))
export const useSoundSettings = (): SoundSettings => parseSound(useValue('sound', store))
export function setSoundSettings(patch: Partial<SoundSettings>): void {
  store.setValue('sound', JSON.stringify({ ...soundSettings(), ...patch }))
}

export const controlSettings = (): ControlSettings => parseControls(store.getValue('controls'))
export const useControlSettings = (): ControlSettings => parseControls(useValue('controls', store))
export function setControlSettings(patch: Partial<ControlSettings>): void {
  store.setValue('controls', JSON.stringify({ ...controlSettings(), ...patch }))
}

const TOUCH = '(pointer: coarse)'

/** Is this mainly a touch screen? (A phone or tablet: its main pointer is a finger.) */
export const isTouch = (): boolean => typeof matchMedia !== 'undefined' && matchMedia(TOUCH).matches

/** isTouch, kept up to date (a tablet docked to a keyboard and trackpad changes its mind). */
export function useIsTouch(): boolean {
  const [touch, setTouch] = useState(isTouch)
  useEffect(() => {
    const m = matchMedia(TOUCH)
    const on = () => setTouch(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return touch
}
