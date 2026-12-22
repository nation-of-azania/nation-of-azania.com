'use client'

import { useRouter } from 'next/navigation'
import { type FormEvent, useState } from 'react'

import { cn } from '@/blocks/components/shared'

import { fieldClass as FIELD, labelClass as LABEL } from './FormControls'
import { safeNextPath } from './safeNext'
import { signIn } from './signIn'

/**
 * The sign-in form, by name and password alone: no account has an email
 * address (./signIn.ts). On success it moves on and refreshes the server
 * components, so they see the new session.
 */

/** Only follow a `?next=` that is a path on this site (no open redirects). */
function safeNext(): string {
  if (typeof window === 'undefined') return '/account'
  return safeNextPath(new URLSearchParams(window.location.search).get('next'))
}

export function LoginForm() {
  const router = useRouter()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<null | string>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError(null)
    const answer = await signIn(username, password)
    if (answer !== 'in') {
      setError(
        answer === 'refused'
          ? 'That sign-in name and password don’t go together. Check both and try again.'
          : 'We couldn’t reach the site. Try again in a moment.',
      )
      setPending(false)
      return
    }
    router.push(safeNext())
    router.refresh()
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      {error ? (
        <p role="alert" className="border border-coral-600/40 bg-coral-600/5 px-3.5 py-2.5 text-sm text-coral-700">
          {error}
        </p>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="username" className={LABEL}>
          Sign-in name
        </label>
        <input
          id="username"
          name="username"
          type="text"
          autoComplete="username"
          autoFocus
          required
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className={FIELD}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="password" className={LABEL}>
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={FIELD}
        />
      </div>
      <button
        type="submit"
        disabled={pending}
        className={cn(
          'mt-1 inline-flex w-full items-center justify-center bg-sea-800 px-5 py-2.5 text-sm font-semibold tracking-wide text-sand-50 transition-colors hover:bg-sea-700',
          pending && 'cursor-not-allowed opacity-70',
        )}
      >
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  )
}
