import Link from 'next/link'

import { cn } from '@/blocks/components/shared'
import { PreviewTools } from '@/components/PreviewTools'
import { RichText } from '@/components/RichText'
import { Breadcrumb } from '@/components/site/Breadcrumb'
import { inkVars } from '@/components/underground/inks'
import css from '@/components/underground/press.module.css'
import { contextHref } from '@/lib/site'

import type { PageProps } from '../types'

/** A standing page of an underground paper, on the paper's own pulp. */
export function Page({ page, chain, draft }: PageProps) {
  const home = chain[chain.length - 1]
  return (
    <article style={inkVars(home)} className="mx-auto max-w-5xl px-4 pt-6 sm:px-6 md:pt-8">
      {draft ? <PreviewTools /> : null}
      {chain.length > 1 ? (
        <Breadcrumb
          chain={chain}
          current={page.title}
          className="mb-4 text-[13px]"
          linkClassName="underline underline-offset-4 hover:decoration-2"
          separatorClassName="text-aniline-500"
        />
      ) : null}
      <h1
        className={cn(
          'text-balance font-stencil text-5xl font-extrabold leading-[0.92] text-aniline-700 md:text-7xl',
          css.overprint,
        )}
      >
        {page.title}
      </h1>
      <RichText
        data={page.content}
        tone="underground"
        className={cn('mt-10 max-w-[42rem] text-[17px] leading-[1.7]', css.opening)}
      />
      <footer className="mt-12">
        <Link
          href={home ? contextHref(home) : '/'}
          className="font-bold underline underline-offset-4 hover:decoration-2"
        >
          Back to {home?.name ?? 'the front sheet'}
        </Link>
      </footer>
    </article>
  )
}
