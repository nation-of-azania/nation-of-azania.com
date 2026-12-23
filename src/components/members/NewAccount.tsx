'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'

import { cn } from '@/blocks/components/shared'
import type { FinishAnswer } from '@/lib/invites'
import { WALKS_ON } from '@/maps/walk'

import { Field, SubmitButton } from './FormControls'
import { NewPassword } from './NewPassword'
import { signIn } from './signIn'

const link = 'font-medium text-sea-700 underline decoration-sea-700/30 underline-offset-[3px] hover:text-sea-900'

export type NewAccountValues = { name: string; username: string; password: string; confirm: string }

type Props = {
  /** Makes the account: an invitation accepted, or a walk finished (src/app/(frontend)/join/actions.ts). */
  send: (values: NewAccountValues) => Promise<FinishAnswer>
  /** What the form says first. */
  lead: ReactNode
  /** Ask for their name in the game too: nobody has named it and nothing has proved it. */
  askName?: boolean
  /** The account exists, before they're signed in. */
  onMade?: () => void
  /** The answer says to start again (a walk that ran out). */
  onOver?: (why?: string) => void
  className?: string
}

/**
 * The form every new account is made with, however its player is known: a
 * sign-in name nobody else knows and a password. It shows what's wrong by
 * field and goes to the first of them, signs in once the account is made,
 * and says so if that last step fails.
 */
export function NewAccount({ send, lead, askName = false, onMade, onOver, className }: Props) {
  const router = useRouter()
  const [values, setValues] = useState<NewAccountValues>({ name: '', username: '', password: '', confirm: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [made, setMade] = useState(false)
  const form = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (Object.keys(errors).length) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [errors])

  const set = (field: keyof NewAccountValues, value: string) => {
    setValues((now) => ({ ...now, [field]: value }))
    if (errors[field]) setErrors((now) => Object.fromEntries(Object.entries(now).filter(([key]) => key !== field)))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setMessage(null)
    try {
      const answer = await send(values)
      if (answer.ok) {
        onMade?.()
        if ((await signIn(answer.username, values.password)) === 'in') {
          router.push('/account')
          router.refresh()
          return
        }
        setMade(true)
      } else if (answer.over && onOver) {
        onOver(answer.message)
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

  const box = cn('border border-sand-300 bg-sand-100/50', className)

  if (made) {
    return (
      <p className={cn(box, 'p-6 text-[15px] leading-relaxed')} role="status">
        Your account is made, but we couldn’t sign you in just now.{' '}
        <Link className={link} href="/login">
          Sign in here
        </Link>
        .
      </p>
    )
  }

  return (
    <form aria-busy={pending || undefined} className={cn(box, 'flex flex-col gap-5 p-5 sm:p-7')} noValidate onSubmit={submit} ref={form}>
      <p className="text-[15px] leading-relaxed text-ink-700">{lead}</p>
      {askName ? (
        <Field
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          error={errors.name}
          hint="As it’s spelt in the game. If you play on Bedrock (phone, tablet or console), put the dot in front."
          label="Your name in the game"
          maxLength={17}
          name="name"
          onChange={(event) => set('name', event.target.value)}
          required
          spellCheck={false}
          value={values.name}
        />
      ) : null}
      {askName ? (
        <p className="border-l-4 border-saffron-500 bg-saffron-100 px-4 py-3 text-sm leading-relaxed text-ink-700">
          <strong className="font-semibold text-ink-900">One more step after this.</strong> You’ll get a short code to post in the game or on
          Discord, so an admin can see it’s really you. Until they’ve confirmed it you can sign in and look around; drawing in your town
          starts after.
        </p>
      ) : null}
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
        {WALKS_ON ? (
          <>
            <Link className={link} href="/login/reset">
              Get back into it
            </Link>{' '}
            instead.
          </>
        ) : (
          <>
            <Link className={link} href="/login">
              Sign in
            </Link>{' '}
            instead. Forgotten how?{' '}
            <Link className={link} href="/login/reset">
              Here’s what to do
            </Link>
            .
          </>
        )}
      </p>
    </form>
  )
}
