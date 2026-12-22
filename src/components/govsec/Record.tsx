'use client'

import { recordOf, useFighters } from '../maps/fighters'
import { FighterCard, WeekStrip } from '../maps/ui/Fighter'

/**
 * What Azeegle Maps already knows of a player, in their file: the battle
 * record it shows everyone (maps/ui/Fighter.tsx). Asked for when a file is
 * first opened, once for all of them, and served by the CDN.
 */

/** The record without its week of hours: the file has their hours already, with what they rest on, and the week is folded under those (WeekByDay). */
export function BattleRecord({ name, now }: { name: string; now: number }) {
  const fighters = useFighters(true)
  const record = recordOf(fighters, name)
  return <FighterCard now={now} record={record && { ...record, hours: null }} state={fighters} tone="panel" />
}

/** The same hours by the day of the week, folded: which evenings, for those who fight. Maps has it for nobody else. */
export function WeekByDay({ name, now }: { name: string; now: number }) {
  const fighters = useFighters(true)
  const hours = recordOf(fighters, name)?.hours
  if (!hours) return null
  return (
    <details className="gs-more">
      <summary>By the day of the week</summary>
      <WeekStrip days={fighters.days} hours={hours} now={now} tone="panel" words={`Their hours online by the day of the week, UTC, over the last ${fighters.days} days.`} />
      <p className="mt-1 text-[13px] text-ink-500">UTC, over the last {fighters.days} days. The stronger the colour, the oftener online; now is ringed.</p>
    </details>
  )
}
