'use client'

import { useEffect, useRef, useState } from 'react'

import { SPRINT_BLOCKS_PER_S } from '@/maps/battle'
import type { Abroad } from '@/maps/abroad'
import { partAt, partFocus, type ClaimPart } from '@/maps/claims'
import { spoken, type MapData } from '@/maps/data'
import { inOutlines, type Bounds, type Outline, type Point } from '@/maps/geo'
import { spawnRoute } from '@/maps/spawn'
import { wrapPoint } from '@/maps/source'
import type { MapSelection } from '@/maps/url'
import type { Siege } from '@/maps/world'

import { useMaps } from '../context'
import { paceFor, useMotion } from '../motion'
import { L, toPoint, useLeaflet } from '../leaflet/canvas'
import { latLngIn, worldAt } from '../leaflet/copies'
import { Icon } from '../ui/icons'
import { privateSpawnNote, useCopy } from '../ui/Readouts'
import { clockOf } from '../warView'

type Land = { slug: string; name: string; bounds: Bounds | null; claims: Outline[]; parts: ClaimPart[] }

/** Whether a town's claims hold a block; its box is asked first, so few towns' corners are gone through. */
const holds = ({ bounds: b, claims }: Land, [x, z]: Point): boolean =>
  b !== null && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && inOutlines([x, z], claims)

/**
 * A spot on the map, asked about: a right click (a long press on a phone)
 * opens a small card there with the block's coordinates, as F3 shows
 * them, to copy; the way there as a player has it, the nearest town's
 * `/t spawn` and the walk from it (src/maps/spawn.ts), to copy; in the war
 * view, how far the spot is from the banner of the siege the view is on,
 * and the sprint; whose land it is, which opens the town (a click on the land
 * doesn't, so this is how a reader deep inside a town, its name off the
 * page, gets to it), looked at in the part asked about; and a way to centre
 * the map there. It closes on a click
 * on the map, a move, Escape or its ×. Over the world's edge, in an echo,
 * it's the same block of the real world, and the card opens where it was
 * asked for. The map's foot used to read the block under the pointer out
 * all the time; it's asked for now.
 */
export function SpotMenu({
  data,
  world,
  siege,
  watch = null,
  onOpen,
}: {
  data: MapData
  /** The world, while it's shown. */
  world: Abroad | null
  siege: Siege | null
  watch?: string | null
  /** Opens a town; none in the war view, where nothing opens and a press on the land chooses its nation. */
  onOpen?: (selection: MapSelection, focus?: Bounds) => void
}) {
  const { map } = useLeaflet()
  const { look } = useMaps()
  const motion = useMotion()
  // The watched player's own pace, when they've been seen moving: the spot's time at it, beside the sprint's.
  const pace = watch ? paceFor(motion, watch, motion.at) : null
  // The spot, and the copy of the world it was asked about in (leaflet/copies.ts).
  const [asked, setAsked] = useState<{ spot: Point; world: number } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const [copied, copy] = useCopy()
  const [copiedWay, copyWay] = useCopy()

  useEffect(() => {
    const open = (event: L.LeafletMouseEvent) => {
      const [x, z] = wrapPoint(toPoint(event.latlng))
      L.DomEvent.preventDefault(event.originalEvent)
      setAsked({ spot: [Math.round(x), Math.round(z)], world: worldAt(map, event.latlng) })
    }
    map.on('contextmenu', open)
    return () => {
      map.off('contextmenu', open)
    }
  }, [map])

  // Placed beside the spot, to the right, else the left, else below, and kept there as the map moves; gone when it does much.
  useEffect(() => {
    const card = ref.current
    if (!asked || !card) return
    L.DomEvent.disableClickPropagation(card)
    L.DomEvent.disableScrollPropagation(card)
    const place = () => {
      const p = map.latLngToContainerPoint(latLngIn(map, asked.spot, asked.world))
      const size = map.getSize()
      const width = card.offsetWidth
      const height = card.offsetHeight
      const margin = 8
      const gap = 14
      const top = Math.min(Math.max(p.y - height / 2, margin), Math.max(margin, size.y - height - margin))
      card.style.setProperty('--az-nib-y', `${p.y - top}px`)
      if (p.x + gap + width <= size.x - margin) {
        card.dataset.side = 'right'
        card.style.transform = `translate(${p.x + gap}px, ${top}px)`
      } else if (p.x - gap - width >= margin) {
        card.dataset.side = 'left'
        card.style.transform = `translate(${p.x - gap - width}px, ${top}px)`
      } else {
        card.dataset.side = 'below'
        const x = Math.min(Math.max(p.x - width / 2, margin), size.x - width - margin)
        card.style.setProperty('--az-nib', `${p.x - x}px`)
        card.style.transform = `translate(${x}px, ${p.y + gap}px)`
      }
    }
    const close = () => setAsked(null)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    map.on('move zoom viewreset resize', place)
    map.on('click zoomstart dragstart', close)
    window.addEventListener('keydown', onKey)
    place()
    return () => {
      map.off('move zoom viewreset resize', place)
      map.off('click zoomstart dragstart', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [asked, map])

  if (!asked) return null
  const { spot } = asked
  const [x, z] = spot
  const place = `${x} ${z}`
  const own: Land | undefined = onOpen && data.towns.find((town) => holds(town, spot))
  const land: Land | undefined = own ?? (onOpen && world?.towns.find((town) => holds(town, spot)))
  const openLand = (town: Land) => {
    const part = partAt(town.parts, town.claims, spot)
    onOpen?.({ kind: own ? 'town' : 'abroad', slug: town.slug }, part ? partFocus(town.parts, town.parts.indexOf(part)) : undefined)
    setAsked(null)
  }
  const route = spawnRoute(spot, data.towns)
  const toBanner = siege ? Math.round(Math.hypot(x - siege.at[0], z - siege.at[1])) : null
  return (
    <div
      aria-label={`The spot at ${x}, ${z}`}
      className="az-chip az-siege-card pointer-events-auto absolute left-0 top-0 z-[500] w-72 max-w-[calc(100%-1rem)] border border-sand-300 bg-sand-50 text-ink-900 shadow-[0_2px_8px_rgba(22,25,31,0.18)]"
      data-side="right"
      ref={ref}
      role="dialog"
    >
      <div className="flex items-start gap-2 px-3 pt-2.5">
        <div className="min-w-0 flex-1">
          <p className="font-label text-[11px] font-semibold uppercase tracking-[0.2em] text-saffron-600">This spot</p>
          <p className="mt-0.5 flex items-baseline gap-3 font-mono text-[15px] tracking-[0.04em] text-ink-900 tabular-nums">
            <span>
              <span className="text-ink-400">X</span> {x} <span className="ml-1 text-ink-400">Z</span> {z}
            </span>
            <button
              aria-label={`Copy ${place}`}
              className="inline-flex items-center gap-1 text-[13px] text-sea-700 underline decoration-dotted underline-offset-2 hover:text-sea-900 focus-visible:outline-saffron-500"
              onClick={() => copy(place)}
              type="button"
            >
              <Icon className="h-3.5 w-3.5" name={copied ? 'check' : 'copy'} />
              <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </p>
        </div>
        <button
          aria-label="Close"
          className="-mr-1 -mt-1 inline-flex h-7 w-7 shrink-0 items-center justify-center text-ink-500 hover:text-sea-900 focus-visible:outline-saffron-500"
          onClick={() => setAsked(null)}
          type="button"
        >
          <Icon className="h-3.5 w-3.5" name="close" />
        </button>
      </div>
      <div className="mt-2 space-y-1.5 border-t border-sand-300/70 px-3 py-2 text-[14px] leading-snug text-ink-700">
        {land ? (
          <p>
            <span className="text-ink-500">In </span>
            <button
              className="text-left font-semibold text-sea-700 underline decoration-dotted underline-offset-2 hover:text-sea-900 focus-visible:outline-saffron-500"
              onClick={() => openLand(land)}
              type="button"
            >
              {spoken(land.name)}
            </button>
          </p>
        ) : null}
        {route ? (
          <p>
            <span className="text-ink-500">The way there: </span>
            <button
              aria-label={`Copy ${route.command}`}
              className="inline-flex items-center gap-1 font-mono text-[13px] tracking-[0.04em] text-sea-700 underline decoration-dotted underline-offset-2 hover:text-sea-900 focus-visible:outline-saffron-500"
              onClick={() => copyWay(route.command)}
              type="button"
            >
              <Icon className="h-3.5 w-3.5" name={copiedWay ? 'check' : 'copy'} />
              <span aria-live="polite">{copiedWay ? 'Copied' : route.command}</span>
            </button>
            {route.then ? <span className="text-ink-500">, {route.then}</span> : null}
            {route.publicSpawn === false ? <span className="block text-[13px] italic text-saffron-600">{privateSpawnNote(route)}</span> : null}
          </p>
        ) : null}
        {toBanner !== null && siege ? (
          <p>
            <span className="font-semibold tabular-nums">{toBanner.toLocaleString('en-GB')} blocks</span> from the banner
            {siege.town ? ` at ${spoken(siege.town)}` : ''} · <span className="font-mono tabular-nums">{clockOf(toBanner / SPRINT_BLOCKS_PER_S)}</span> at a sprint
            {pace !== null && pace > SPRINT_BLOCKS_PER_S && watch ? (
              <>
                , <span className="font-mono tabular-nums">{clockOf(toBanner / pace)}</span> at {watch}’s pace ({pace} b/s)
              </>
            ) : null}
          </p>
        ) : null}
        <p>
          <button
            className="text-sea-700 underline decoration-dotted underline-offset-2 hover:text-sea-900 focus-visible:outline-saffron-500"
            onClick={() => {
              look({ centre: spot })
              setAsked(null)
            }}
            type="button"
          >
            Centre the map here
          </button>
        </p>
      </div>
    </div>
  )
}
