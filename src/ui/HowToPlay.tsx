import { List, Stack, Text } from '@mantine/core'
import type { ReactElement } from 'react'
import { CLEAR_FRACTION } from '../../engine/rules'

/** The rules in a few lines (shown from the menu and the pause dialog). */
export function HowToPlay(): ReactElement {
  const goal = Math.round(CLEAR_FRACTION * 100)
  return (
    <Stack gap="sm">
      <Text>The mob is loose in the paddock. Build fences to pen them into less and less of it.</Text>
      <List spacing={6} size="sm">
        <List.Item>
          Tap the paddock to start a fence. Two kelpies run it out both ways until each end meets a fence.
        </List.Item>
        <List.Item>
          Swipe across or down to choose the direction. You can also use the arrows button in the corner, right-click,
          or press Space.
        </List.Item>
        <List.Item>If a jumbuck bumps a fence while it is still going up, that half falls down and you lose a life.</List.Item>
        <List.Item>When a fence is finished, any patch with no jumbucks in it is yours.</List.Item>
        <List.Item>Claim {goal}% of the paddock to clear the level. Every level adds another jumbuck.</List.Item>
        <List.Item>Watch the clock: running out of time costs a life too.</List.Item>
      </List>
      <Text size="sm" c="dimmed">
        Keyboard: arrow keys aim, Enter builds, Space turns the fence, P or Escape pauses (the cog does too, and
        holds the settings).
      </Text>
    </Stack>
  )
}
