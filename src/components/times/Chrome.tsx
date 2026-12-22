'use client'

import { usePathname } from 'next/navigation'
import { createContext, useContext, type ReactNode } from 'react'

import { AccountLinkFor, useAccountName } from '@/components/site/AccountLink'

/**
 * The client side of the Times' masthead and footer. The paper wears its
 * full front (nameplate, ears, band) on the front page alone, its statement
 * of independence where stories are listed, and next to nothing around a
 * story. The shell is a layout, which can't see the address on the server
 * without making the page dynamic, so it draws both versions and ByPage
 * chooses between them, on the server's render as in the browser.
 */

const AccountName = createContext<null | string>(null)

/** Asks who is signed in, once for every masthead below it. */
export function AccountProvider({ children }: { children: ReactNode }) {
  return <AccountName value={useAccountName()}>{children}</AccountName>
}

/** "Sign in", or the name of whoever is. */
export function Account({ className }: { className?: string }) {
  return <AccountLinkFor name={useContext(AccountName)} className={className} />
}

export function ByPage({
  full,
  at,
  children,
}: {
  /** What the paper wears at `at`. */
  full: ReactNode
  at: string[]
  /** What it wears everywhere else: around a story, a standing page, a draft, a missing page. */
  children: ReactNode
}) {
  return at.includes(usePathname() ?? '/') ? full : children
}
