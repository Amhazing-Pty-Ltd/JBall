import { ActionIcon, Tooltip } from '@mantine/core'
import { IconArrowsHorizontal, IconArrowsVertical, IconHeartFilled, IconPlayerPauseFilled } from '@tabler/icons-react'
import type { ReactElement } from 'react'
import { CLEAR_FRACTION } from '../../engine/rules'
import type { Hud as HudState } from '../game/controller'

const clock = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

interface Props {
  hud: HudState
  onToggle(): void
  onPause(): void
}

/** The bar over the paddock: level, lives, claimed, clock, score, and the two controls. */
export function Hud({ hud, onToggle, onPause }: Props): ReactElement {
  const across = hud.orientation === 'h'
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
          <Tooltip label="Change fence direction (Space or right-click)" openDelay={400}>
            <ActionIcon
              size={44}
              radius="md"
              variant="filled"
              className="hud-dir"
              aria-label={across ? 'Fence direction: across. Change to up and down' : 'Fence direction: up and down. Change to across'}
              onClick={onToggle}
            >
              {across ? <IconArrowsHorizontal size={26} stroke={2.4} /> : <IconArrowsVertical size={26} stroke={2.4} />}
            </ActionIcon>
          </Tooltip>
          <ActionIcon size={44} radius="md" variant="default" aria-label="Pause" onClick={onPause}>
            <IconPlayerPauseFilled size={22} />
          </ActionIcon>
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
