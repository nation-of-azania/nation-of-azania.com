import { cn } from '@/blocks/components/shared'
import { Rows } from '@/components/gazette/parts'
import { hasPicture, Picture } from '@/components/gazette/pictures'
import { Standing } from '@/components/gazette/Standing'
import { Crest } from '@/components/site/Crest'
import { Link } from '@/components/site/Link'
import { dress } from '@/components/styles'
import { FRONT_LIST } from '@/lib/gazette'
import { archiveHref, contextHref, emblemOf, feedHref, getSiteTree } from '@/lib/site'

import type { SectionProps } from '../types'

/**
 * An office's page: its sign on the orange of the record, its name and what it
 * is, the offices and pages below it, and its entries. An office with a
 * style (GirlieTown) has its own paper, title face and mark.
 */
export async function Section({ context, chain, style, subContexts, pages, record }: SectionProps) {
  const tree = await getSiteTree()
  const top = chain[0] ?? context
  const above = chain.slice(1, -1)
  const worn = dress('gazette', style)
  const { Mark: Sign } = worn
  const emblem = emblemOf(chain.slice(1))
  const { entries = [], inForce = [], kept = [] } = record ?? {}
  const links = [...subContexts.map((child) => ({ href: contextHref(child), label: child.name })), ...pages]
  const listed = entries.slice(0, FRONT_LIST * 2)

  return (
    <div className={cn('gz-paper gz-orange gz-fill', worn.wears && 'gz-styled')} style={worn.attrs.style}>
      <header className="gz-row gz-head gz-place">
        <div className="gz-side gz-sign">
          {hasPicture(emblem) ? <Picture className="gz-emblem" media={emblem} sizes="110px" /> : Sign ? <Sign /> : <Crest />}
        </div>
        {above.length ? (
          <p className="gz-kind">
            {above.map((office) => (
              <Link className="gz-link" href={contextHref(office)} key={office.id}>
                {office.name}
              </Link>
            ))}
          </p>
        ) : null}
        <h1 className="gz-title">{context.name}</h1>
        <div className="gz-main">
          {context.tagline ? <p className="gz-excerpt">{context.tagline}</p> : null}
          {links.length || inForce.length || kept.length ? (
            <div className="gz-cols gz-place-cols">
              <ul className="gz-links">
                {links.map((link) => (
                  <li key={link.href}>
                    <Link className="gz-link gz-strong gz-tap" href={link.href}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="gz-margin">
                <Standing also={false} decrees={inForce} kept={kept} lists={[]} top={top} />
              </div>
            </div>
          ) : null}
        </div>
      </header>
      {listed.length ? (
        <Rows entries={listed} home={top.name} tree={tree} />
      ) : (
        <div className="gz-row">
          <p className="gz-main">Nothing has been entered into the record from here yet.</p>
        </div>
      )}
      <div className="gz-row gz-foot">
        <p className="gz-main gz-links">
          <Link
            className="gz-link gz-strong gz-tap"
            href={archiveHref(top, null, 1, entries.length > listed.length ? context.name : null)}
          >
            {entries.length > listed.length ? `All ${entries.length} entries in the register` : 'The whole register'}
          </Link>
          <a className="gz-link gz-tap" href={feedHref(context)} type="application/rss+xml">
            Follow {context.name} by RSS
          </a>
        </p>
      </div>
    </div>
  )
}
