import type { Ware } from '@/business/rules'

import './business.css'
import { SignMark } from './Shopfront'

/** Says a chest shop really sells it, in the game. Oak wherever it stands, on the map or on Azeegle Business. */
export function ChestFlag({ className = '' }: { className?: string }) {
  return (
    <span className={`az-chest inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-semibold ${className}`}>
      <SignMark className="h-3 w-3 shrink-0" sign="chest" />
      Chest shop
    </span>
  )
}

/**
 * Roughly what a place sells: a paper label for each thing, side by side as
 * on a shelf's edge, in its keeper's order. Most are made up, so a label is
 * whole as it is; one a chest shop really sells has the flag tied to its end.
 * `small` is the map's panel: its parchment, and square corners. `most`
 * shows that many and counts the rest, where the whole list is a click away.
 */
export function Wares({ wares, className = '', small = false, most = Infinity }: { wares: Ware[]; className?: string; small?: boolean; most?: number }) {
  if (!wares.length) return null
  // Never "and one more": the one fits where the words would stand.
  const shown = wares.length > most + 1 ? wares.slice(0, most) : wares
  return (
    <ul aria-label="What it sells" className={`flex flex-wrap ${small ? 'gap-1.5 text-[14px]' : 'gap-2 text-[15px]'} ${className}`}>
      {shown.map((ware, i) => (
        <li className={`az-ware flex max-w-full items-stretch leading-snug ${small ? 'az-ware-map' : ''}`} key={i}>
          <span className={`min-w-0 [overflow-wrap:anywhere] ${small ? 'px-2 py-1' : 'px-2.5 py-1'}`}>
            {ware.item}
            {ware.chest ? <span className="sr-only">, </span> : null}
          </span>
          {ware.chest ? <ChestFlag className="px-1.5 text-[12px]" /> : null}
        </li>
      ))}
      {shown.length < wares.length ? <li className="self-center px-1">and {wares.length - shown.length} more</li> : null}
    </ul>
  )
}
