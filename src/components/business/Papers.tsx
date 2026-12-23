import Link from 'next/link'

import type { PaperLine } from '@/lib/businessPages'

import { H2, many, QUIET } from './ui'

/**
 * The papers a company owns, on its page: a rack of small front pages, one
 * for each press firm from another nation, licensed for Azeegle News, whose
 * licence-holder named this company. Each says where it is from, under
 * which licence, what it is about, and where it's read: its nation's branch
 * of Azeegle News, or its own website, which leaves the site and says so.
 * Drawn in CSS alone: the page stays as light as it was.
 */

const READ = 'inline-flex min-h-11 items-center gap-1.5 font-semibold text-azeegle-sea underline decoration-azeegle-sky decoration-2 underline-offset-4 hover:decoration-azeegle-sea [overflow-wrap:anywhere]'

/** Lines of print nobody has to read: a column of grey bars, for the eye only. */
function Print({ widths }: { widths: string[] }) {
  return (
    <span aria-hidden="true" className="flex flex-1 flex-col gap-[5px]">
      {widths.map((width, i) => (
        <span className="block h-[3px] rounded-full bg-[#c5d6e0]" key={i} style={{ width }} />
      ))}
    </span>
  )
}

function Paper({ paper }: { paper: PaperLine }) {
  return (
    // The offset shadows are the copies under the top one.
    <li className="flex min-w-0 flex-col border-2 border-azeegle-ink bg-[#fffdf6] px-4 pb-2 pt-3 shadow-[4px_4px_0_#fffdf6,5px_5px_0_1px_#9fbdd0,9px_9px_0_#fffdf6,10px_10px_0_1px_#c5d6e0]">
      <p className="flex flex-wrap justify-between gap-x-4 text-[13px] font-semibold uppercase tracking-[0.08em]">
        <span className="min-w-0 [overflow-wrap:anywhere]">{paper.home}</span>
        {paper.number ? <span className="whitespace-nowrap">Licence No. {paper.number}</span> : null}
      </p>
      <h3 className="mt-1.5 border-y-2 border-azeegle-ink py-2 text-center font-news text-[1.75rem] font-semibold leading-[1.05] tracking-[-0.01em] text-balance [overflow-wrap:anywhere]">
        {paper.name}
      </h3>
      {paper.motto ? <p className="mt-2 text-center text-[15px] italic leading-snug [overflow-wrap:anywhere]">{paper.motto}</p> : null}
      <p className="mt-2.5 leading-snug [overflow-wrap:anywhere]">{paper.covers}</p>
      <span aria-hidden="true" className="mt-3 flex gap-4">
        <Print widths={['100%', '92%', '97%', '60%']} />
        <Print widths={['95%', '100%', '88%', '72%']} />
      </span>
      {paper.suspendedAt ? (
        <p className="mt-3 border-l-4 border-[#a3321c] pl-3 text-[15px] font-semibold leading-snug text-[#a3321c]">
          Licence suspended. Nothing new appears from it; what was published stays.
        </p>
      ) : null}
      <p className="mt-auto pt-2 text-[15px]">
        {paper.href && paper.host ? (
          <a className={READ} href={paper.href} rel="noopener nofollow ugc">
            <span>
              Read it at {paper.host}
              <span className="sr-only"> (leaves Azeegle)</span>
            </span>
            <span aria-hidden="true">↗</span>
          </a>
        ) : paper.href ? (
          <Link className={READ} href={paper.href} prefetch={false}>
            <span>
              Read it in Azeegle News<span className="sr-only">: {paper.name}</span>
            </span>
            <span aria-hidden="true">→</span>
          </Link>
        ) : (
          <span className={`inline-flex min-h-11 items-center ${QUIET}`}>Nothing of it is up in Azeegle News yet.</span>
        )}
      </p>
      {paper.href && paper.host ? <p className={`-mt-1.5 pb-1 text-[13px] ${QUIET}`}>Its own website. This link leaves Azeegle.</p> : null}
    </li>
  )
}

export function Papers({ papers, name }: { papers: PaperLine[]; name: string }) {
  if (!papers.length) return null
  return (
    <section aria-labelledby="papers">
      <h2 className={H2} id="papers">
        In the press: {many(papers.length, 'paper')}
      </h2>
      <p className={`mt-2 max-w-2xl leading-relaxed ${QUIET}`}>
        {papers.length === 1 ? 'A press firm' : 'Press firms'} from another nation, licensed by Azania’s Government to appear in Azeegle News.{' '}
        {papers.length === 1 ? 'It says' : 'Each says'} <span className="[overflow-wrap:anywhere]">{name}</span> owns it. Who owns {papers.length === 1 ? 'the company' : 'the company in turn'} is
        on this page. We only keep the rack, and we keep it very well.
      </p>
      {/* Room right and below for the copies under each paper. */}
      <ul className={`mt-5 grid gap-x-7 gap-y-8 pb-3 pr-3 ${papers.length > 1 ? 'sm:grid-cols-2' : 'max-w-md'}`}>
        {papers.map((paper) => (
          <Paper key={paper.id} paper={paper} />
        ))}
      </ul>
    </section>
  )
}
