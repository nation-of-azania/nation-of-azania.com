'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

import { clearanceOf } from '@/access/govsec'

import { AzeegleSymbol } from '../azeegle/Wordmark'

/**
 * Auth-aware entry point to the resident area, for the site navs. Shows a
 * "Sign in" link (→ /login) for visitors and the resident's name (→ /account)
 * once signed in.
 *
 * The session is checked on the CLIENT via /session (Payload's /api/users/me,
 * without starting Payload for a visitor who isn't signed in) so the
 * surrounding pages stay statically cacheable — reading the cookie on the server
 * would force every page that renders a nav to become dynamic. The signed-out
 * label is the initial (server-rendered) state, so hydration matches for the
 * common anonymous case; a signed-in visitor sees it resolve to their name.
 */
export function AccountLink({ className }: { className?: string }) {
  return <AccountLinkFor name={useAccountName()} className={className} />
}

/**
 * The same for the government's masthead, with the way to Azeegle GovSec
 * before the name of an account cleared to read it (src/access/govsec.ts).
 * It comes with the name, from the same answer, so the bar moves once; for
 * anyone else there's nothing, and nothing in the page as served. A plain
 * link: the router would fetch the page ahead and keep a copy.
 */
export function GovernmentAccountLink({ className }: { className: string }) {
  const { name, cleared } = useAccount()
  return (
    <>
      {cleared ? <GovSecLink className={`-my-3.5 min-h-11 shrink-0 ${className}`} /> : null}
      <AccountLinkFor name={name} className={`${className} ${cleared ? 'max-w-[10rem] truncate sm:max-w-[16rem]' : ''}`} />
    </>
  )
}

/** The way to Azeegle GovSec, for an account `useAccount` says is cleared; nobody else is shown it. */
export function GovSecLink({ className = '' }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load, so nothing of the page is ever prefetched
    <a aria-label="Azeegle GovSec" className={`inline-flex items-center gap-1.5 ${className}`} href="/govsec">
      <AzeegleSymbol className="h-4 w-4 shrink-0" />
      GovSec
    </a>
  )
}

/**
 * The name of whoever is signed in, once /session has said; null for a
 * visitor. It asks once, when the component that uses it mounts: a design
 * whose masthead changes from page to page asks above both and hands the
 * name down (src/components/times/Chrome.tsx), so turning a page asks nothing.
 */
export const useAccountName = (): null | string => useAccount().name

/** That name, and whether the account is cleared to read GovSec. */
export function useAccount(): { name: null | string; cleared: boolean } {
  const [account, setAccount] = useState<{ name: null | string; cleared: boolean }>({ name: null, cleared: false })

  useEffect(() => {
    let cancelled = false
    fetch('/session', { cache: 'no-store', credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return
        const user = data?.user as { name?: string; username?: string } | null | undefined
        if (user) setAccount({ name: user.name ?? user.username ?? 'My Register', cleared: clearanceOf(user) !== null })
      })
      .catch(() => {
        // Stay on the signed-out affordance if the check fails.
      })
    return () => {
      cancelled = true
    }
  }, [])

  return account
}

/** The link itself, for a name already known. */
export function AccountLinkFor({ name, className }: { name: null | string; className?: string }) {
  return name ? (
    <Link href="/account" className={className}>
      {name}
    </Link>
  ) : (
    <Link href="/login" className={className}>
      Sign in
    </Link>
  )
}
