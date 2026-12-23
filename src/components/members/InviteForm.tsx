'use client'

import { accept } from '@/app/(frontend)/join/actions'

import { NewAccount } from './NewAccount'

/**
 * A new account from an invitation, with no walk (src/lib/invites.ts): for
 * the player an admin named on it, or, when it names nobody, for whoever
 * says which player they are, which an admin then confirms by the code they
 * post (src/lib/claims.ts).
 */
export function InviteForm({ code, named }: { code: string; named: boolean }) {
  return (
    <NewAccount
      askName={!named}
      lead={named ? 'Choose how you’ll sign in, and you’re in.' : 'Tell us who you are in the game, and choose how you’ll sign in.'}
      send={({ name, ...signIn }) => accept({ code, ...(named ? {} : { name }), ...signIn })}
    />
  )
}
