'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { preload } from 'react-dom'

import { AccountLinkFor, GovSecLink, useAccount } from '@/components/site/AccountLink'
import { Link } from '@/components/site/Link'
import { NavLink } from '@/components/site/NavLink'

type Entry = { href: string; label: string }

type Props = {
  /** The Gazette's front page. */
  home: string
  /** Its register. */
  register: string
  /** Its sanction lists, under their short names. */
  lists: Entry[]
  /** The offices, then the standing pages. */
  places: Entry[]
  /** The rest of the site. */
  elsewhere: Entry[]
  /** The flag's sun, risen (src/components/site/Flag.tsx). */
  sun: ReactNode
  /** The address of the typeface, to fetch before the stylesheet asks for it (./font.ts). */
  font: string
}

/**
 * The Gazette's masthead, red like the top of the flag: the name as wide as the
 * page on its front, where the yellow band below has the sun
 * (src/components/designs/gazette/Home.tsx), and small on every other page,
 * where the sun rises beside it from a bar of yellow. The shell is a layout,
 * which can't see the address on the server without making its pages
 * dynamic, so this reads it, on the server's render as in the browser. It
 * also asks once who is signed in, above both versions, and for the
 * typeface: from the shell itself, a server component, the request would go
 * out from every page that only fetches a page of the Gazette ahead.
 *
 * On a phone the two most wanted pages stand under the name, and the rest
 * in a menu that opens without script and closes on the next page.
 */
export function Masthead({ home, register, lists, places, elsewhere, sun, font }: Props) {
  preload(font, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' })
  const pathname = usePathname() ?? '/'
  const front = pathname === home
  const { name, cleared } = useAccount()

  const pages: (Entry & { exact?: boolean })[] = [
    { href: home, label: 'Front page', exact: true },
    { href: register, label: 'Register' },
    ...lists,
    ...places,
  ]
  // On a phone: the register, and the page asked for most after it.
  const second = lists[0] ?? places[0]
  const account = (
    <>
      {cleared ? <GovSecLink className="gz-account" /> : null}
      <AccountLinkFor className="gz-account" name={name} />
    </>
  )

  return (
    <header className="gz-masthead">
      {front ? null : <div className="gz-sunrise">{sun}</div>}
      <Link aria-label="Azania Gazette, front page" className={front ? 'gz-front-name' : 'gz-page-name'} href={home}>
        <span className="gz-name">
          <span>Azania</span> <span>Gazette</span>
        </span>
      </Link>
      <div className="gz-row">
        <div className="gz-main">
          <div className="gz-nav">
            <nav aria-label="Gazette">
              {pages.map((page) => (
                <NavLink exact={page.exact} href={page.href} key={page.href}>
                  {page.label}
                </NavLink>
              ))}
            </nav>
            <nav aria-label="Elsewhere">
              {elsewhere.map((page) => (
                <Link href={page.href} key={page.href}>
                  {page.label}
                </Link>
              ))}
              {account}
            </nav>
          </div>
          <nav aria-label="Gazette, menu" className="gz-phone" key={pathname}>
            <div className="gz-short">
              <NavLink href={register}>
                <span>Register</span>
              </NavLink>
              {second ? (
                <NavLink href={second.href}>
                  <span>{second.label}</span>
                </NavLink>
              ) : null}
            </div>
            <details className="gz-menu">
              <summary>
                <span>Menu</span>
                <span>Close</span>
              </summary>
              <div>
                {pages.map((page) => (
                  <NavLink exact={page.exact} href={page.href} key={page.href}>
                    <span>{page.label}</span>
                  </NavLink>
                ))}
                <div>
                  {elsewhere.map((page) => (
                    <Link href={page.href} key={page.href}>
                      {page.label}
                    </Link>
                  ))}
                  {account}
                </div>
              </div>
            </details>
          </nav>
        </div>
      </div>
      {front ? null : <div className="gz-bar" />}
    </header>
  )
}
