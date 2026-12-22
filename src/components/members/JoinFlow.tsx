'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'

import { join } from '@/app/(frontend)/join/actions'
import type { Walk as WalkState } from '@/maps/walk'

import { Field, SubmitButton } from './FormControls'
import { NewPassword } from './NewPassword'
import { signIn } from './signIn'
import { forgetWalk, Walk } from './walk/Walk'
import { WalkSteps } from './WalkNotes'

const link = 'font-medium text-sea-700 underline decoration-sea-700/30 underline-offset-[3px] hover:text-sea-900'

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
  const router = useRouter()
  const [values, setValues] = useState({ username: '', password: '', confirm: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [made, setMade] = useState(false)
  const form = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (Object.keys(errors).length) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [errors])

  const set = (field: keyof typeof values, value: string) => {
    setValues((now) => ({ ...now, [field]: value }))
    if (errors[field]) setErrors((now) => Object.fromEntries(Object.entries(now).filter(([key]) => key !== field)))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setMessage(null)
    try {
      const answer = await join({ token: walk.token, ...values })
      if (answer.ok) {
        forgetWalk('join', code)
        if ((await signIn(answer.username, values.password)) === 'in') {
          router.push('/account')
          router.refresh()
          return
        }
        setMade(true)
      } else if (answer.over) {
        again(answer.message)
        return
      } else {
        setErrors(answer.errors ?? {})
        setMessage(answer.message ?? null)
      }
    } catch {
      setMessage('We couldn’t reach the site. Check your connection and try again.')
    }
    setPending(false)
  }

  if (made) {
    return (
      <p className="border border-t-0 border-sand-300 bg-sand-100/50 p-6 text-[15px] leading-relaxed" role="status">
        Your account is made, but we couldn’t sign you in just now.{' '}
        <Link className={link} href="/login">
          Sign in here
        </Link>
        .
      </p>
    )
  }

  return (
    <form aria-busy={pending || undefined} className="flex flex-col gap-5 border border-t-0 border-sand-300 bg-sand-100/50 p-5 sm:p-7" noValidate onSubmit={submit} ref={form}>
      <p className="text-[15px] leading-relaxed text-ink-700">Last bit: how you’ll sign in from now on.</p>
      <Field
        autoCapitalize="none"
        autoComplete="username"
        autoCorrect="off"
        error={errors.username}
        hint="A secret one, just for signing in. Not your player name: everyone can see that. 3 to 30 letters, digits, dashes or underscores."
        label="Sign-in name"
        maxLength={30}
        name="username"
        onChange={(event) => set('username', event.target.value)}
        required
        spellCheck={false}
        value={values.username}
      />
      <NewPassword confirm={values.confirm} errors={errors} onChange={set} password={values.password} />
      <div role="alert">
        {message ? (
          <p className="border border-coral-600/40 bg-coral-600/5 px-3.5 py-2.5 text-sm leading-relaxed text-coral-700">{message}</p>
        ) : null}
      </div>
      <SubmitButton className="min-h-12 w-full sm:w-fit" pending={pending} pendingLabel="Making your account…">
        Make my account
      </SubmitButton>
      <p className="text-sm text-ink-500">
        Had an account already?{' '}
        <Link className={link} href="/login/reset">
          Get back into it
        </Link>{' '}
        instead.
      </p>
    </form>
  )
}
