import { PreviewTools } from '@/components/PreviewTools'
import { RichText } from '@/components/RichText'
import { Breadcrumb } from '@/components/site/Breadcrumb'
import { COLUMN } from '@/components/times/Masthead'

import type { PageProps } from '../types'

/** A standing page: its title over a black rule and its text in the column a story's stands in, with the way back up when it sits on a desk. */
export function Page({ page, chain, draft }: PageProps) {
  return (
    <article className={COLUMN}>
      {draft ? <PreviewTools /> : null}
      <header className="border-b-4 border-news-900 pb-6 pt-7 md:pb-8 md:pt-11">
        {chain.length > 1 ? (
          <Breadcrumb
            chain={chain}
            className="mb-3 text-[14px] font-semibold"
            linkClassName="text-cinnabar underline-offset-4 hover:underline"
            separatorClassName="text-news-500"
          />
        ) : null}
        <h1 className="max-w-[1060px] text-balance font-news text-[clamp(38px,5.6vw,72px)] font-bold leading-[0.98] tracking-[-0.024em] [overflow-wrap:anywhere]">
          {page.title}
        </h1>
      </header>
      <RichText
        className="max-w-[660px] pb-12 pt-7 md:pb-16 md:pt-10 lg:ml-[268px]"
        data={page.content}
        tone="times"
      />
    </article>
  )
}
