import type { Ware } from '@/business/rules'

import './business.css'

/**
 * What a chest shop sells, as the signs on its chests: the item, and under
 * it the price in its keeper's words, if they wrote one. Words on a sign
 * and nothing more: nobody buys anything on this page.
 */
export function Wares({ wares, className = '', small = false }: { wares: Ware[]; className?: string; small?: boolean }) {
  if (!wares.length) return null
  return (
    <ul
      aria-label="On its signs"
      className={`grid gap-2 ${small ? 'grid-cols-[repeat(auto-fill,minmax(6.75rem,1fr))]' : 'grid-cols-[repeat(auto-fill,minmax(8.25rem,1fr))]'} ${className}`}
    >
      {wares.map((ware, i) => (
        <li className="az-sign flex min-h-[3.4rem] flex-col items-center justify-center px-2 pb-2 pt-1.5 text-center leading-tight" key={i}>
          <span className={`font-semibold [overflow-wrap:anywhere] ${small ? 'text-[13px]' : 'text-[15px]'}`}>{ware.item}</span>
          {ware.price ? <span className={`[overflow-wrap:anywhere] ${small ? 'text-[12.5px]' : 'text-sm'}`}>{ware.price}</span> : null}
        </li>
      ))}
    </ul>
  )
}
