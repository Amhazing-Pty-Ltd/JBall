// Settings: sound (the master switch, the volume, a switch for each kind with
// a sample to hear it) and the direction button (hide it with a mouse, or
// choose its corner on a touch screen). Opened from the cog in play, which
// pauses, and from the menu. The Insignia sound panel, in Jumbuck's words.

import { ActionIcon, Group, SegmentedControl, Stack, Switch, Text, Title, Tooltip } from '@mantine/core'
import { IconPlayerPlay } from '@tabler/icons-react'
import { useEffect, useRef, type ReactElement } from 'react'
import { setControlSettings, setSoundSettings, useControlSettings, useIsTouch, useSoundSettings } from '../lib/settings'
import { sfx } from '../sound/sfx'
import { SOUND_KINDS } from '../sound/sounds'

export function SettingsPanel(): ReactElement {
  return (
    <Stack gap="lg">
      <SoundSettings />
      <ControlSettings />
    </Stack>
  )
}

function SoundSettings(): ReactElement {
  const s = useSoundSettings()
  const pct = Math.round(s.volume * 100)
  const slider = useRef<HTMLInputElement>(null)

  // A sample at the new volume once the slider is let go (or each key step):
  // the native change event, which React's onChange does not give.
  useEffect(() => {
    const el = slider.current
    if (!el) return
    const onChange = () => sfx('claim', { preview: true, step: 5 })
    el.addEventListener('change', onChange)
    return () => el.removeEventListener('change', onChange)
  }, [])

  return (
    <section aria-labelledby="settings-sound">
      <Title order={4} mb={6} id="settings-sound">
        Sound
      </Title>
      <Stack gap="sm">
        <Switch
          color="var(--control-on)"
          label="Sound effects"
          checked={s.on}
          onChange={(e) => {
            const on = e.currentTarget.checked
            setSoundSettings({ on })
            if (on) sfx('claim', { preview: true, step: 5 })
          }}
        />
        {/* A native range input (modern-web-guidance `slider`), coloured to match. */}
        <div className="sound-volume" data-disabled={!s.on || undefined}>
          <label htmlFor="sound-volume">Volume</label>
          <input
            ref={slider}
            id="sound-volume"
            type="range"
            min={0}
            max={100}
            step={5}
            value={pct}
            disabled={!s.on}
            aria-valuetext={`${pct}%`}
            onChange={(e) => setSoundSettings({ volume: Number(e.currentTarget.value) / 100 })}
          />
          <output htmlFor="sound-volume">{pct}%</output>
        </div>
        {SOUND_KINDS.map((k) => (
          <Group key={k.value} justify="space-between" wrap="nowrap" align="flex-start" gap="xs">
            {/* The label alone names it; the description is read once, by aria-describedby, not twice. */}
            <Switch
              color="var(--control-on)"
              label={k.label}
              aria-label={k.label}
              description={k.help}
              checked={s[k.value]}
              disabled={!s.on}
              onChange={(e) => {
                const on = e.currentTarget.checked
                setSoundSettings({ [k.value]: on })
                if (on) sfx(k.sample, { preview: true })
              }}
            />
            <Tooltip label="Play a sample" openDelay={400}>
              <ActionIcon variant="subtle" color="gray" size="lg" aria-label={`Play a sample: ${k.label}`} onClick={() => sfx(k.sample, { preview: true })}>
                <IconPlayerPlay size={18} />
              </ActionIcon>
            </Tooltip>
          </Group>
        ))}
        <Text size="sm" c="dimmed">
          The sounds are made on your device, so nothing is downloaded, and they play under your device's own volume.
        </Text>
      </Stack>
    </section>
  )
}

function ControlSettings(): ReactElement {
  const c = useControlSettings()
  const touch = useIsTouch()
  return (
    <section aria-labelledby="settings-controls">
      <Title order={4} mb={6} id="settings-controls">
        Direction button
      </Title>
      {touch ? (
        <Stack gap={6}>
          <Text size="sm">Which bottom corner it sits in. Left is where a thumb joystick would be.</Text>
          <SegmentedControl
            aria-label="Direction button corner"
            fullWidth
            value={c.touchSide}
            onChange={(v) => setControlSettings({ touchSide: v === 'left' ? 'left' : 'right' })}
            data={[
              { value: 'left', label: 'Bottom left' },
              { value: 'right', label: 'Bottom right' },
            ]}
          />
        </Stack>
      ) : (
        // The switch carries its own name: with a description, Mantine's label wraps both and the name reads twice.
        <Switch
          color="var(--control-on)"
          label="Show the direction button"
          aria-label="Show the direction button"
          description="Space and right-click turn the fence as well."
          checked={c.desktopButton}
          onChange={(e) => setControlSettings({ desktopButton: e.currentTarget.checked })}
        />
      )}
    </section>
  )
}
