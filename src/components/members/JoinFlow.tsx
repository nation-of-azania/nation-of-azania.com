'use client'

import { join } from '@/app/(frontend)/join/actions'
import type { Walk as WalkState } from '@/maps/walk'

import { NewAccount } from './NewAccount'
import { forgetWalk, Walk } from './walk/Walk'
import { WalkSteps } from './WalkNotes'

/** A new account, by invitation: the walk, then a private sign-in name and a password. */
export function JoinFlow({ code }: { code: string }) {
  return (
    <Walk
      code={code}
      intro={
        <>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-500">
            Nobody has to vouch for you. You show it’s you by walking, since only you can move your player.
          </p>
          <WalkSteps last="Choose a sign-in name and a password." />
        </>
      }
      purpose="join"
    >
      {(walk, again) => <Choose again={again} code={code} walk={walk} />}
    </Walk>
  )
}

function Choose({ walk, code, again }: { walk: WalkState; code: string; again: (why?: string) => void }) {
  return (
    <NewAccount
      className="border-t-0"
      lead="Last bit: how you’ll sign in from now on."
      onMade={() => forgetWalk('join', code)}
      onOver={again}
      send={({ username, password, confirm }) => join({ token: walk.token, username, password, confirm })}
    />
  )
}
