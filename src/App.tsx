import { Button, Group, Modal, Stack, Table, Text, Title } from '@mantine/core'
import { IconPlayerPlayFilled, IconSettings } from '@tabler/icons-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactElement } from 'react'
import { useTable, useValue } from 'tinybase/ui-react'
import { CLEAR_FRACTION, ballCount } from '../engine/rules'
import type { GameEvent } from '../engine/engine'
import { GAME_NAME, GAME_TAGLINE } from '../shared/game'
import { APP_VERSION } from '../shared/version'
import { GameController, type Hud as HudState } from './game/controller'
import { dirButtonSide } from './lib/controls'
import { BUILD_SHORT } from './lib/env'
import { KEEP, SCORES_TABLE, overflow, placeFor, ranked } from './lib/scores'
import { useControlSettings, useIsTouch } from './lib/settings'
import { setIdle } from './lib/update'
import { sfx } from './sound/sfx'
import { store } from './store/store'
import { HowToPlay } from './ui/HowToPlay'
import { DirButton, Hud } from './ui/Hud'
import { SettingsPanel } from './ui/Settings'

type Screen = 'menu' | 'play' | 'paused' | 'cleared' | 'over'

const EMPTY_HUD: HudState = { level: 1, lives: 0, claimed: 0, time: 0, score: 0, orientation: 'v' }
/** How long the cleared and game-over buttons ignore a press after the dialog opens. */
const DIALOG_SETTLE_MS = 600

const ordinal = (n: number): string => {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`
}

declare global {
  interface Window {
    /** The live controller, for the browser drive (tools/test/shots.mjs). */
    __jball?: GameController
  }
}

export default function App(): ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const ctl = useRef<GameController | null>(null)
  const [screen, setScreen] = useState<Screen>('menu')
  const [hud, setHud] = useState<HudState>(EMPTY_HUD)
  const [howTo, setHowTo] = useState<'closed' | 'open' | 'first'>('closed')
  /** Settings opened from the menu (in play, the cog's pause dialog holds them). */
  const [menuSettings, setMenuSettings] = useState(false)
  const controls = useControlSettings()
  const touch = useIsTouch()
  // What the cleared and game-over dialogs show, copied when the event lands so
  // a dialog fading out never shows the next game's numbers.
  const [result, setResult] = useState<{ level: number; score: number; bonus: number; claimed: number; place: number | null }>({
    level: 1,
    score: 0,
    bonus: 0,
    claimed: 0,
    place: null,
  })
  // A Space or Enter still in flight from play must not skip the result: the
  // dialogs' buttons wait a moment after they open.
  const shownAt = useRef(0)
  const settled = () => performance.now() - shownAt.current > DIALOG_SETTLE_MS
  const scores = useTable(SCORES_TABLE, store)
  const seenHowTo = useValue('seenHowTo', store) === true
  const screenRef = useRef(screen)
  screenRef.current = screen

  // A new build reloads the page only on the menu (src/lib/update.ts).
  useEffect(() => {
    setIdle(screen === 'menu')
  }, [screen])

  const onEvent = useCallback((e: GameEvent) => {
    const g = ctl.current?.state
    if (!g) return
    if (e.type === 'cleared') {
      shownAt.current = performance.now()
      setResult({ level: g.level, score: g.score, bonus: e.bonus, claimed: Math.floor((g.claimed / g.interior) * 100), place: null })
      setScreen('cleared')
    } else if (e.type === 'over') {
      const rows = store.getTable(SCORES_TABLE)
      const place = placeFor(rows, g.score)
      if (place !== null) {
        store.addRow(SCORES_TABLE, { score: g.score, level: g.level, at: new Date().toISOString() })
        for (const id of overflow(store.getTable(SCORES_TABLE))) store.delRow(SCORES_TABLE, id)
      }
      shownAt.current = performance.now()
      setResult({ level: g.level, score: g.score, bonus: 0, claimed: Math.floor((g.claimed / g.interior) * 100), place })
      setScreen('over')
      // After the knock or the clock that ended it.
      sfx(place === 1 ? 'best' : 'over', { delay: 0.45 })
    }
  }, [])

  useEffect(() => {
    const c = new GameController(canvasRef.current!, {
      onHud: setHud,
      onEvent,
      onPauseRequest: () => {
        if (screenRef.current === 'play') {
          ctl.current?.setPaused(true)
          setScreen('paused')
        }
      },
    })
    ctl.current = c
    window.__jball = c
    return () => {
      c.destroy()
      ctl.current = null
    }
  }, [onEvent])

  const play = () => {
    if (!seenHowTo) {
      setHowTo('first')
      return
    }
    ctl.current?.newGame()
    setScreen('play')
  }
  const pause = () => {
    ctl.current?.setPaused(true)
    setScreen('paused')
  }
  const resume = () => {
    ctl.current?.setPaused(false)
    setScreen('play')
  }
  const toMenu = () => {
    ctl.current?.toAttract()
    setScreen('menu')
  }
  const closeHowTo = () => {
    const first = howTo === 'first'
    setHowTo('closed')
    if (first) {
      store.setValue('seenHowTo', true)
      ctl.current?.newGame()
      setScreen('play')
    }
  }

  const best = ranked(scores).slice(0, 5)
  const inGame = screen !== 'menu'
  const side = dirButtonSide(controls, touch)

  // The paddock is laid out around the direction button's corner, before the
  // next frame deals a new game its shape (a layout effect: it runs in the
  // same commit as the click that started play).
  useLayoutEffect(() => {
    ctl.current?.setButtonSide(inGame ? side : null)
  }, [inGame, side])

  return (
    <div className={`app ${inGame ? 'in-game' : 'at-menu'}`}>
      {inGame && <Hud hud={hud} onSettings={pause} />}
      <main className="stage">
        <canvas ref={canvasRef} className="paddock" aria-label={`${GAME_NAME} paddock`} />
        {screen === 'play' && side && <DirButton across={hud.orientation === 'h'} side={side} onToggle={() => ctl.current?.toggleOrientation()} />}
        {screen === 'menu' && (
          <section className="menu" aria-labelledby="menu-title">
            <Stack gap="md" align="center">
              <div className="menu-head">
                <Title id="menu-title" order={1} className="menu-title">
                  {GAME_NAME}
                </Title>
                <Text className="menu-tagline">{GAME_TAGLINE}</Text>
              </div>
              <Button size="lg" leftSection={<IconPlayerPlayFilled size={20} />} onClick={play} autoFocus>
                Play
              </Button>
              <Group gap="xs" justify="center">
                <Button variant="subtle" color="gray" onClick={() => setHowTo('open')}>
                  How to play
                </Button>
                <Button variant="subtle" color="gray" leftSection={<IconSettings size={18} />} onClick={() => setMenuSettings(true)}>
                  Settings
                </Button>
              </Group>
              {best.length > 0 && (
                <div className="menu-scores">
                  <Text size="sm" fw={700} ta="center" mb={4}>
                    Best on this device
                  </Text>
                  <Table withRowBorders={false} verticalSpacing={2} fz="sm">
                    <Table.Tbody>
                      {best.map((r, i) => (
                        <Table.Tr key={r.id}>
                          <Table.Td>{i + 1}.</Table.Td>
                          <Table.Td ta="right">{r.score.toLocaleString('en-AU')}</Table.Td>
                          <Table.Td c="dimmed">level {r.level}</Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                </div>
              )}
              <footer className="menu-foot">
                <picture>
                  {/* The 2026 mark, a light/dark pair (md-claude brand change 20261208-one-yellow). It is 1087 × 1740. */}
                  <source srcSet="/amhazing-mark-dark-web.svg" media="(prefers-color-scheme: dark)" />
                  <img src="/amhazing-mark-web.svg" alt="" width={18} height={28} />
                </picture>
                <span>
                  An Amhazing game · v{APP_VERSION} · build {BUILD_SHORT}
                </span>
              </footer>
            </Stack>
          </section>
        )}
      </main>

      <Modal opened={howTo !== 'closed'} onClose={closeHowTo} title="How to play" centered size="md">
        <HowToPlay />
        <Group justify="flex-end" mt="md">
          <Button onClick={closeHowTo} data-autofocus>
            {howTo === 'first' ? 'Let’s go' : 'Got it'}
          </Button>
        </Group>
      </Modal>

      <Modal opened={screen === 'paused' && howTo === 'closed'} onClose={resume} title="Paused" centered size="md">
        <Stack gap="md">
          <Button onClick={resume} data-autofocus>
            Resume
          </Button>
          <SettingsPanel />
          <Group grow>
            <Button variant="default" onClick={() => setHowTo('open')}>
              How to play
            </Button>
            <Button variant="default" onClick={toMenu}>
              Quit to menu
            </Button>
          </Group>
        </Stack>
      </Modal>

      <Modal opened={menuSettings} onClose={() => setMenuSettings(false)} title="Settings" centered size="md">
        <SettingsPanel />
        <Group justify="flex-end" mt="md">
          <Button onClick={() => setMenuSettings(false)} data-autofocus>
            Done
          </Button>
        </Group>
      </Modal>

      <Modal
        opened={screen === 'cleared'}
        onClose={() => undefined}
        withCloseButton={false}
        closeOnClickOutside={false}
        closeOnEscape={false}
        title={`Level ${result.level} cleared`}
        centered
        size="sm"
      >
        <Stack gap="xs">
          <Text>
            You claimed {result.claimed}% of the paddock (you needed {Math.round(CLEAR_FRACTION * 100)}%).
          </Text>
          <Text>
            Bonus <strong>{result.bonus.toLocaleString('en-AU')}</strong> for lives and time left.
          </Text>
          <Text>
            Score <strong data-testid="cleared-score">{result.score.toLocaleString('en-AU')}</strong>
          </Text>
          <Text size="sm" c="dimmed">
            Next up: level {result.level + 1}, with {ballCount(result.level + 1)} jumbucks.
          </Text>
          <Button
            mt="sm"
            data-autofocus
            onClick={() => {
              if (!settled()) return
              ctl.current?.nextLevel()
              setScreen('play')
            }}
          >
            Next level
          </Button>
        </Stack>
      </Modal>

      <Modal
        opened={screen === 'over'}
        onClose={() => settled() && toMenu()}
        withCloseButton={false}
        closeOnClickOutside={false}
        title="Game over"
        centered
        size="sm"
      >
        <Stack gap="xs">
          <Text>
            You reached level {result.level} with <strong data-testid="over-score">{result.score.toLocaleString('en-AU')}</strong> points.
          </Text>
          {result.place === 1 && <Text fw={700}>That’s your best score on this device.</Text>}
          {result.place !== null && result.place > 1 && <Text>That’s your {ordinal(result.place)} best on this device (it keeps {KEEP}).</Text>}
          <Group grow mt="sm">
            <Button variant="default" onClick={() => settled() && toMenu()}>
              Menu
            </Button>
            <Button
              data-autofocus
              onClick={() => {
                if (!settled()) return
                ctl.current?.newGame()
                setScreen('play')
              }}
            >
              Play again
            </Button>
          </Group>
        </Stack>
      </Modal>
    </div>
  )
}
