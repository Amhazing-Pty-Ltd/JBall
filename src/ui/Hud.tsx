import { ActionIcon, Tooltip } from '@mantine/core'
import { IconArrowsHorizontal, IconArrowsVertical, IconHeartFilled, IconSettings } from '@tabler/icons-react'
import type { ReactElement } from 'react'
import { CLEAR_FRACTION } from '../../engine/rules'
import type { Hud as HudState } from '../game/controller'
import type { Side } from '../lib/controls'

const clock = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

interface Props {
  hud: HudState
  onSettings(): void
}

/** The bar over the paddock: level, lives, claimed, clock, score, and the cog (pause and settings). */
export function Hud({ hud, onSettings }: Props): ReactElement {
  const target = Math.round(CLEAR_FRACTION * 100)
  return (
    <header className="hud">
      <div className="hud-row">
        <dl className="hud-stats">
          <div>
            <dt>Level</dt>
            <dd data-testid="hud-level">{hud.level}</dd>
          </div>
          <div>
            <dt>Lives</dt>
            <dd data-testid="hud-lives" className="hud-lives">
              <IconHeartFilled size={14} aria-hidden />
              {hud.lives}
            </dd>
          </div>
          <div>
            <dt>Claimed</dt>
            <dd data-testid="hud-claimed">{hud.claimed}%</dd>
          </div>
          <div>
            <dt>Time</dt>
            <dd data-testid="hud-time" className={hud.time <= 10 ? 'hud-warn' : undefined}>{clock(hud.time)}</dd>
          </div>
          <div>
            <dt>Score</dt>
            <dd data-testid="hud-score">{hud.score.toLocaleString('en-AU')}</dd>
          </div>
        </dl>
        <div className="hud-tools">
          <Tooltip label="Pause and settings (P or Escape)" openDelay={400}>
            <ActionIcon size={44} radius="md" variant="default" aria-label="Pause and settings" onClick={onSettings}>
              <IconSettings size={24} />
            </ActionIcon>
          </Tooltip>
        </div>
      </div>
      <div
        className="hud-progress"
        role="progressbar"
        aria-label="Paddock claimed"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={hud.claimed}
      >
        <span className="hud-progress-fill" style={{ width: `${Math.min(100, hud.claimed)}%` }} />
        <span className="hud-progress-goal" style={{ left: `${target}%` }} />
      </div>
    </header>
  )
}

interface DirProps {
  across: boolean
  side: Side
  onToggle(): void
}

/**
 * The fence-direction button, floating in a bottom corner of the paddock's
 * stage, where a thumb rests (the paddock is laid out around it:
 * src/game/layout.ts). Its label names the direction now.
 */
export function DirButton({ across, side, onToggle }: DirProps): ReactElement {
  return (
    <Tooltip label="Change fence direction (Space or right-click)" openDelay={400} position={side === 'right' ? 'left' : 'right'}>
      <ActionIcon
        size="var(--dir-size)"
        radius="xl"
        variant="filled"
        className="dir-button"
        data-side={side}
        aria-label={across ? 'Fence direction: across. Change to up and down' : 'Fence direction: up and down. Change to across'}
        onClick={onToggle}
      >
        {across ? <IconArrowsHorizontal size={32} stroke={2.4} /> : <IconArrowsVertical size={32} stroke={2.4} />}
      </ActionIcon>
    </Tooltip>
  )
}
