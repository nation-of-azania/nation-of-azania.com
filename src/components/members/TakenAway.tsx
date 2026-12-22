import { formatDate } from '@/components/site/format'
import type { Trashed } from '@/lib/playerPage'

import { PutBack } from './RowActions'

/** What's been taken off the map, theirs or by them, and the way to put it back while it's kept (src/maps/standing.ts → TRASH_DAYS). */
export function TakenAway({ trashed }: { trashed: Trashed[] }) {
  if (trashed.length === 0) return null
  return (
    <section aria-labelledby="taken-away" className="mt-10 border border-sand-300 bg-sand-100/50 px-5 pt-5 sm:px-6">
      <h3 className="font-display text-xl text-sea-950" id="taken-away">
        Taken off the map
      </h3>
      <ul className="mt-2 divide-y divide-sand-300">
        {trashed.map((item) => (
          <li className="flex min-w-0 flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6" key={item.key}>
            <div className="min-w-0">
              <p className="font-semibold text-ink-900 [overflow-wrap:anywhere]">{item.name}</p>
              <p className="mt-0.5 text-[13px] leading-snug text-ink-500">
                {item.what} · {item.byThem ? 'You took it away' : 'Taken away by the town’s mayor or an admin'} on {formatDate(item.deletedAt)}
                {item.mayRestore && item.goneAt ? ` · Kept until ${formatDate(item.goneAt)}` : ''}
              </p>
            </div>
            {item.mayRestore ? (
              <div className="shrink-0">
                <PutBack collection={item.collection} id={item.id} name={item.name} />
              </div>
            ) : (
              <p className="shrink-0 text-[13px] text-ink-500 sm:max-w-52 sm:text-right">Only whoever took it away, or an admin, can put it back.</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
