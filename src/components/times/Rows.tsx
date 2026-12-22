import { cn } from '@/blocks/components/shared'
import type { Article } from '@/payload-types'

import { Story } from './Story'

/** Columns on a wide page. Two abreast on a tablet, an odd first story across both. */
const COLUMNS: Record<number, string> = {
  2: 'md:grid-cols-2',
  3: 'md:grid-cols-2 lg:grid-cols-3',
  4: 'md:grid-cols-2 lg:grid-cols-4',
}

/** The hairline between two columns, down the middle of the gap. */
export const BETWEEN =
  "md:before:absolute md:before:inset-y-0 md:before:-left-[30px] md:before:w-px md:before:bg-news-300 md:before:content-['']"

/**
 * The black rule over a story on a phone, where they stand one under the
 * other. A story on a sheet of its own needs none: its paper sets it apart.
 */
export const OVER = 'max-md:border-t max-md:border-news-900 max-md:py-5 max-md:has-data-sheet:border-0 max-md:has-data-sheet:pt-1.5'

/**
 * Stories in rows that they fill to the edge (src/components/times/compose.ts),
 * with a black rule over each row and hairlines between the columns; on a
 * phone, one under the other with a rule between. `ruled` says that the
 * page has drawn the first row's rule already, being at its top.
 */
export function Rows({ rows, ruled = false }: { rows: Article[][]; ruled?: boolean }) {
  return rows.map((row, at) => {
    const [first] = row
    const over = at === 0 && ruled ? 'max-md:py-5' : OVER
    const rule = at === 0 && ruled ? '' : 'md:border-t md:border-news-900'
    if (row.length === 1) {
      return (
        <div className={cn('md:pb-10 md:pt-7', over, rule)} key={first.id}>
          <Story article={first} eager={at === 0 && ruled} shape="wide" />
        </div>
      )
    }
    return (
      <div className={cn('grid grid-cols-1 md:gap-x-[60px] md:gap-y-7 md:pb-10 md:pt-7', rule, COLUMNS[row.length])} key={first.id}>
        {row.map((article, index) => (
          <div
            className={cn(
              'relative',
              index === 0 ? over : OVER,
              // The hairline stands before every column but the first, on a tablet's two as on the full row.
              index > 0 && BETWEEN,
              row.length === 3 && index === 0 && 'md:max-lg:col-span-2 md:max-lg:border-b md:max-lg:border-news-900 md:max-lg:pb-7',
              row.length === 3 && index === 1 && 'md:max-lg:before:hidden',
              row.length === 4 && index === 2 && 'md:max-lg:before:hidden',
            )}
            key={article.id}
          >
            <Story
              article={article}
              className="md:h-full"
              shape={row.length === 4 ? 'narrow' : row.length === 3 && index === 0 ? 'first' : 'column'}
            />
          </div>
        ))}
      </div>
    )
  })
}
