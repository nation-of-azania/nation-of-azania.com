import type { Between, PlayerFile, Report, Sure } from '@/govsec/report'

import { kindOf, tieWords } from './places'
import { homeOf, same } from './words'

/**
 * What there is between nations, taken out of the report for the picture of
 * them all (./Relations.tsx) and for one nation's file. Pure.
 */

/** What a battle is, wherever its sides are told. */
export const BATTLE = 'A battle is an hour-long fight at a siege: one nation attacks a town, another defends it, and others may come to help either.'
/** How two nations' sides are told (src/govsec/company.ts → nationTies). */
export const SIDES = 'Side by side: one came to the other’s siege and fought for it, in three battles or more, two of its players at least, and took its banner for it at least once. Helping the same third nation doesn’t count. Against each other: one besieged the other, or they were on opposite sides as often.'
export const COMPANY = 'Worked out from the map: near each other calmly on more than one day, or moving on together. Near isn’t always together.'

/** How two stand in battle, by which they were more often; null for two never in one. */
export type Lean = 'beside' | 'against' | 'both' | null
export const leanOf = ({ beside, against }: { beside: number; against: number }): Lean => (!beside && !against ? null : beside === against ? 'both' : beside > against ? 'beside' : 'against')
/** How sure a side is, by the battles, as a tie between two players is. */
export const sureOfBattles = (battles: number): Sure => (battles >= 10 ? 'good' : battles >= 5 ? 'fair' : 'low')

/** What there is between two nations abroad: Azania's own are on their page. */
export const betweenAbroad = (report: Report): Between[] => (report.between ?? []).filter((one) => !one.ours)

/** One nation's view of another. */
export type Facing = Omit<Between, 'a' | 'b'> & { nation: string }
export function facingsOf(between: Between[], nation: string): Facing[] {
  return between.flatMap(({ a, b, ...rest }) => (same(a, nation) ? [{ ...rest, nation: b }] : same(b, nation) ? [{ ...rest, nation: a }] : []))
}
/** What a nation's file says of it: Azania too, marked, to whoever has it in their report. */
export function facingsIn(report: Report, nation: string): Facing[] {
  const home = homeOf(report)?.name
  return facingsOf(report.between ?? [], nation).map(({ ours: _, ...one }) => ({ ...one, ...(same(one.nation, home) && { ours: true as const }) }))
}

/** Players of two nations who keep company, the closest first: those the files name, which may not be all. */
export function friendsBetween(report: Report, a: string, b: string): { one: PlayerFile; other: string; words: string; sure?: Sure }[] {
  const pairs = new Map<string, { one: PlayerFile; other: string; words: string; sure?: Sure; weight: number }>()
  for (const [from, to] of [[a, b], [b, a]])
    for (const player of report.players)
      if (same(player.nation, from))
        for (const tie of player.with) {
          const id = [player.name, tie.name].sort().join('\n')
          if (same(tie.nation, to) && kindOf(tie) === 'company' && !pairs.has(id)) pairs.set(id, { one: player, other: tie.name, words: tieWords(tie), sure: tie.sure, weight: (tie.meetings ?? tie.readings) + 2 * (tie.moved ?? 0) })
        }
  return [...pairs.values()].sort((one, other) => other.weight - one.weight)
}

/** The picture has room for this many nations; a phone's is this big, in pixels, and a page's is wider. */
const DRAWN = 14
export const PICTURE = { width: 340, height: 420 }
/** A name's room in it: words are wrapped once they're longer than this many letters. */
const LINE = 13
export type Camp = { nation: string; /** From left and top, 0–1. */ x: number; y: number }

/**
 * The nations in a plane, so that those who fight together stand together
 * and those who fight each other stand apart: each pushes every other off,
 * battles on one side pull, battles against push harder. Always the same for
 * the same report, on the server and in any browser: nothing here but sums
 * and square roots, which every machine rounds alike.
 */
export function campsOf(between: Between[]): { camps: Camp[]; left: number } {
  const sums = new Map<string, { battles: number; company: number }>()
  for (const { a, b, beside, against, company } of between)
    for (const nation of [a, b]) {
      const sum = sums.get(nation) ?? { battles: 0, company: 0 }
      sums.set(nation, { battles: sum.battles + beside + against, company: sum.company + company })
    }
  const all = [...sums].sort((one, other) => other[1].battles - one[1].battles || other[1].company - one[1].company || (one[0] < other[0] ? -1 : 1)).map(([nation]) => nation)
  const names = all.slice(0, DRAWN)
  const at = new Map(names.map((nation, i) => [nation, i]))
  const fought = between.some(({ beside, against }) => beside + against > 0)
  // Out in a spiral to begin with, a golden angle on from the one before.
  let [turnX, turnY] = [1, 0]
  const spots = names.map((_, i) => {
    const out = 30 * Math.sqrt(i + 0.5)
    const spot = { x: turnX * out, y: turnY * out }
    ;[turnX, turnY] = [turnX * -0.737368878 - turnY * 0.675490294, turnX * 0.675490294 + turnY * -0.737368878]
    return spot
  })
  const ties = between.flatMap(({ a, b, beside, against, company }) => {
    const [i, j] = [at.get(a), at.get(b)]
    return i === undefined || j === undefined ? [] : [{ i, j, pull: fought ? beside - against : Math.sqrt(company) }]
  })
  const steps = 300
  for (let step = 0; step < steps; step++) {
    const moves = spots.map(({ x, y }) => ({ x: -x * 0.02, y: -y * 0.015 }))
    const push = (i: number, j: number, by: (gap: number) => number) => {
      const [dx, dy] = [spots[j].x - spots[i].x, spots[j].y - spots[i].y]
      const gap = Math.sqrt(dx * dx + dy * dy) || 1
      const far = by(gap) / gap
      moves[i].x -= dx * far
      moves[i].y -= dy * far
      moves[j].x += dx * far
      moves[j].y += dy * far
    }
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) push(i, j, (gap) => 1600 / (gap + 10))
    for (const { i, j, pull } of ties) {
      const force = Math.sqrt(Math.abs(pull))
      push(i, j, (gap) => (pull > 0 ? -force * 0.045 * Math.max(0, gap - 70) : (force * 900) / (gap + 20)))
    }
    const most = 12 * (1 - step / steps)
    spots.forEach((spot, i) => {
      const { x, y } = moves[i]
      const far = Math.sqrt(x * x + y * y) || 1
      spot.x += (x / far) * Math.min(most, far)
      spot.y += (y / far) * Math.min(most, far)
    })
  }
  const { width, height } = PICTURE
  const boxes = names.map((name) => {
    const letters = name.length
    return { half: Math.min(letters, LINE) * 4.1 + 15, tall: letters > LINE ? 27 : 20 }
  })
  const [xs, ys] = [spots.map(({ x }) => x), spots.map(({ y }) => y)]
  const fitted = (value: number, all: number[], room: number, margin: number) => {
    const [least, most] = [Math.min(...all), Math.max(...all)]
    return margin + ((value - least) / (most - least || 1)) * (room - 2 * margin)
  }
  for (const spot of spots) [spot.x, spot.y] = [fitted(spot.x, xs, width, 60), fitted(spot.y, ys, height, 34)]
  // Then no name over another, on a phone; anything wider has only more room.
  // Nor, where there are few enough lines to see to, a line behind a name it has nothing to do with.
  const clear = ties.length <= 2 * names.length
  for (let round = 0; round < 300; round++) {
    if (clear && round < 200)
      for (const { i, j } of ties)
        spots.forEach((spot, k) => {
          if (k === i || k === j) return
          const [a, b] = [spots[i], spots[j]]
          const [x, y] = [b.x - a.x, b.y - a.y]
          const long = x * x + y * y || 1
          const along = ((spot.x - a.x) * x + (spot.y - a.y) * y) / long
          if (along <= 0 || along >= 1) return
          const [offX, offY] = [spot.x - a.x - along * x, spot.y - a.y - along * y]
          const off = Math.sqrt(offX * offX + offY * offY)
          const room = 14 + (boxes[k].half * Math.abs(y) + boxes[k].tall * Math.abs(x)) / Math.sqrt(long)
          if (off >= room) return
          // Dead on the line: off to one side of it, whichever.
          const [awayX, awayY] = off > 0.01 ? [offX / off, offY / off] : [-y / Math.sqrt(long), x / Math.sqrt(long)]
          spot.x += awayX * 1.5
          spot.y += awayY * 1.5
        })
    spots.forEach((a, i) => {
      for (let j = i + 1; j < spots.length; j++) {
        const b = spots[j]
        const [overX, overY] = [boxes[i].half + boxes[j].half + 6 - Math.abs(a.x - b.x), boxes[i].tall + boxes[j].tall + 10 - Math.abs(a.y - b.y)]
        if (overX <= 0 || overY <= 0) continue
        if (overX < overY) {
          const by = (a.x < b.x ? -overX : overX) / 2
          a.x += by
          b.x -= by
        } else {
          const by = (a.y < b.y ? -overY : overY) / 2
          a.y += by
          b.y -= by
        }
      }
      a.x = Math.min(width - boxes[i].half - 2, Math.max(boxes[i].half + 2, a.x))
      a.y = Math.min(height - boxes[i].tall - 2, Math.max(boxes[i].tall + 2, a.y))
    })
  }
  return { camps: names.map((nation, i) => ({ nation, x: spots[i].x / width, y: spots[i].y / height })), left: all.length - names.length }
}

/** Where up to five stand above the one in the middle, by how many they are, so that no line to one runs behind another; below, the same turned over. */
const ROUND: [number, number][][] = [
  [],
  [[0.5, 0.12]],
  [[0.25, 0.13], [0.75, 0.13]],
  [[0.5, 0.07], [0.18, 0.22], [0.82, 0.22]],
  [[0.3, 0.07], [0.7, 0.07], [0.17, 0.27], [0.83, 0.27]],
  [[0.5, 0.07], [0.17, 0.07], [0.83, 0.07], [0.17, 0.31], [0.83, 0.31]],
]
/** One nation in the middle: above it those with it, below it those against it, the ones with most to them; and, where no side is asked about, half above and half below. */
export function roundOf(nation: string, ties: { nation: string; weight: number; below: boolean | null }[]): { camps: Camp[]; left: number } {
  const most = [...ties].sort((a, b) => b.weight - a.weight)
  const sided = most.some((one) => one.below !== null)
  const [above, below] = [false, true].map((side) => most.filter((one, i) => (sided ? (one.below ?? false) === side : i % 2 === Number(side))).slice(0, ROUND.length - 1))
  const camps = [
    { nation, x: 0.5, y: 0.5 },
    ...above.map((one, i) => ({ nation: one.nation, x: ROUND[above.length][i][0], y: ROUND[above.length][i][1] })),
    ...below.map((one, i) => ({ nation: one.nation, x: ROUND[below.length][i][0], y: 1 - ROUND[below.length][i][1] })),
  ]
  return { camps, left: ties.length + 1 - camps.length }
}
