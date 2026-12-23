import { preload } from 'react-dom'

import { Copies } from '@/components/gazette/Copies'
import { ENCODE_SANS } from '@/components/gazette/font'
import { Footer } from '@/components/gazette/Footer'
import { Masthead } from '@/components/gazette/Masthead'
import { Crest } from '@/components/site/Crest'
import { slotVars } from '@/components/styles/slots'
import { shortListName } from '@/gazette/words'
import { archiveHref, contextHref } from '@/lib/site'

import type { ShellProps } from '../types'

import '@/components/gazette/gazette.css'

/**
 * Chrome for the Gazette (Government, /gov): the masthead, the footer, and
 * the strip that runs down the left of everything between them, painted by
 * each page for itself. The whole look is one stylesheet,
 * src/components/gazette/gazette.css; the style slots are set here for
 * everything inside, and an entry in a style overrides them on its own
 * element.
 */
export function Shell({ nav, children }: ShellProps) {
  preload(ENCODE_SANS, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' })
  return (
    <div className="gazette" style={slotVars('gazette')}>
      <a className="gz-skip" href="#content">
        Skip to content
      </a>
      <Masthead
        crest={<Crest />}
        elsewhere={[{ href: '/maps', label: 'Maps' }, ...nav.elsewhere.map(({ href, label }) => ({ href, label }))]}
        home={contextHref(nav.top)}
        lists={nav.lists.map((list) => ({ ...list, label: shortListName(list.label) }))}
        places={[...nav.sections, ...nav.pages]}
        register={archiveHref(nav.top)}
      />
      <main id="content" tabIndex={-1}>
        {children}
      </main>
      <Footer nav={nav} />
      <Copies />
    </div>
  )
}
