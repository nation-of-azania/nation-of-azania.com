import type { Bounds } from '@/maps/geo'
import { markRoom, nameRoom, type PressRoom, type PressTarget } from '@/maps/press'
import type { MapSelection } from '@/maps/url'

import type { Live, Rect } from './projection'

/** What a press opens: something with a page, looked at elsewhere than at itself when it's an outpost (`focus`), or a siege's card. */
export type Opens = { selection: MapSelection; focus?: Bounds } | { siege: string }

/** Everything on one copy of the world that opens at a press: each layer says its own, where it draws them. */
export type Target = PressTarget<Opens>

/** A name's box, for a press; none for one that's held in reserve, which isn't drawn. */
export const shownName = (label: (Rect & { live?: Live }) | null | undefined): Rect | null =>
  label && !label.live?.reserve ? label : null

const px = (n: number) => n.toFixed(1)

/**
 * The room round everything that opens at a press (src/maps/press.ts),
 * drawn as nothing at all under the marks and names, so a near miss lands
 * on it rather than on the ground, with a hand for a cursor. Two paths,
 * however many there are: the marks' discs, each a stroke of no length to
 * speak of with a round cap, so they keep their size mid-zoom as the marks
 * do; and a box for each name, and for each mark too large for the disc.
 * It only catches: what a press opens is asked of the same rule, by
 * whoever draws this, wherever in the crowd the press fell.
 */
export function PressLayer({ targets, room }: { targets: Target[]; room: PressRoom }) {
  let discs = ''
  let boxes = ''
  const box = ({ x, y, width, height }: Rect) => {
    boxes += `M${px(x)} ${px(y)}h${px(width)}v${px(height)}h${px(-width)}Z`
  }
  for (const { mark, name, exact } of targets) {
    if (mark) discs += `M${px(mark.x)} ${px(mark.y)}h.01`
    if (name) box(nameRoom(name, room, exact))
  }
  return (
    <g className="az-press az-hit" style={{ cursor: 'pointer' }}>
      <path d={discs} fill="none" stroke="transparent" strokeLinecap="round" strokeWidth={2 * room.mark} />
      {targets.map(({ mark }, index) =>
        // One drawn larger than that has a disc of its own.
        mark && markRoom(mark.r, room) > room.mark ? (
          <path d={`M${px(mark.x)} ${px(mark.y)}h.01`} fill="none" key={index} stroke="transparent" strokeLinecap="round" strokeWidth={2 * markRoom(mark.r, room)} />
        ) : null,
      )}
      <path d={boxes} fill="transparent" stroke="none" />
    </g>
  )
}
