import { cn } from '@/blocks/components/shared'
import { contextOf } from '@/components/site/format'
import { composeFront } from '@/components/times/compose'
import { Directory } from '@/components/times/Directory'
import { COLUMN } from '@/components/times/Masthead'
import { BETWEEN, OVER, Rows } from '@/components/times/Rows'
import { Lead, Story } from '@/components/times/Story'

import type { HomeProps } from '../types'

/**
 * The Times' front page: a lead (the pinned story, else the newest), the
 * next ones in a column beside it, the rest in rows below, and at the foot
 * what else is inside. How many go where follows from the stories
 * themselves (src/components/times/compose.ts), so it is a full page with
 * one story as with thirteen.
 */
export function Home({ top, sections, pinned, latest }: HomeProps) {
  const front = composeFront(pinned, latest)
  // A desk with a story on the front is found through it; the others are listed at the foot.
  const printed = [...pinned, ...latest].map((article) => `${contextOf(article)?.path ?? ''}/`)
  const desks = sections.filter((desk) => !printed.some((path) => path.startsWith(`${desk.path}/`)))

  if (!front) {
    return (
      <div className={COLUMN}>
        <div className="py-20 md:py-28">
          <h2 className="max-w-[900px] text-balance font-news text-[38px] font-bold leading-none tracking-[-0.022em] md:text-[62px]">
            The presses are warm, but the front page is bare.
          </h2>
          <p className="mt-5 max-w-[620px] font-story text-xl leading-[1.45]">
            No stories have been filed yet. When the first is published, it prints here.
          </p>
        </div>
        <Directory desks={desks} top={top} />
      </div>
    )
  }

  const { lead, side, rows } = front
  return (
    <div className={COLUMN}>
      <div
        className={cn(
          'pt-5 md:pb-11 md:pt-[30px]',
          side.length > 0 ? 'pb-2.5 lg:grid lg:grid-cols-[minmax(0,1fr)_340px]' : 'pb-6',
        )}
      >
        <div className={cn(side.length > 0 && 'lg:pr-[30px]')}>
          <Lead alone={side.length === 0} article={lead} />
        </div>
        {side.length > 0 ? (
          <div className="max-md:mt-6 md:max-lg:mt-9 md:max-lg:grid md:max-lg:grid-cols-2 md:max-lg:gap-x-[60px] md:max-lg:gap-y-7 md:max-lg:border-t md:max-lg:border-news-900 md:max-lg:pt-7 lg:flex lg:flex-col lg:gap-y-7 lg:border-l lg:border-news-300 lg:pl-[30px]">
            {side.map(({ article, pictured }, index) => (
              <div
                className={cn(
                  'relative',
                  OVER,
                  index > 0 && 'lg:border-t lg:border-news-900 lg:pt-[22px]',
                  // On a tablet two abreast under the lead, an odd last one across both.
                  index === 1 && cn(BETWEEN, 'lg:before:hidden'),
                  side.length % 2 === 1 && index === side.length - 1 && 'md:max-lg:col-span-2',
                )}
                key={article.id}
              >
                <Story article={article} pictured={pictured} sizes="(min-width: 1024px) 309px, (min-width: 768px) 45vw, 128px" />
              </div>
            ))}
          </div>
        ) : null}
      </div>
      <Rows rows={rows} />
      <Directory desks={desks} top={top} />
    </div>
  )
}
