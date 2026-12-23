import { cn } from '@/blocks/components/shared'
import { COLUMN, H1 } from '@/components/news/parts'
import { PreviewTools } from '@/components/PreviewTools'
import { RichText } from '@/components/RichText'

import type { PageProps } from '../types'

/** A standing page of Azeegle News, such as who may write in it: a sheet of its own on the page. */
export function Page({ page, draft }: PageProps) {
  return (
    <article className={cn(COLUMN, 'max-w-4xl pb-16 pt-8 md:pb-24 md:pt-12')}>
      {draft ? <PreviewTools /> : null}
      <div className="rounded-3xl bg-white px-5 py-8 shadow-[0_1px_2px_rgba(11,42,64,0.1)] md:px-12 md:py-12">
        <h1 className={cn(H1, 'text-balance text-[2.25rem] [overflow-wrap:anywhere] md:text-[3.25rem]')}>{page.title}</h1>
        <RichText className="mt-7 max-w-[42rem] [&_li::marker]:text-azeegle-sea" data={page.content} tone="hub" />
      </div>
    </article>
  )
}
