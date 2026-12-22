'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'

import { resetPassword } from '@/app/(frontend)/join/actions'
import { LinkButton } from '@/components/site/LinkButton'
import type { Walk as WalkState } from '@/maps/walk'

import { SubmitButton } from './FormControls'
import { NewPassword } from './NewPassword'
import { signIn } from './signIn'
import { forgetWalk, Walk } from './walk/Walk'
import { WalkSteps } from './WalkNotes'

/** Back into an account whose password, or sign-in name, is forgotten: the same walk as made it. */
export function ResetFlow() {
  const [done, setDone] = useState<{ username: string; inside: boolean } | null>(null)
  if (done) return <Done {...done} />
  return (
    <Walk
      intro={
        <>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-500">
            Show it’s you by walking in the game. Then choose a new password, and we’ll remind you of your sign-in name.
          </p>
          <WalkSteps last="Choose a new password." />
        </>
      }
      purpose="reset"
    >
      {(walk, again) => <Choose again={again} onDone={setDone} walk={walk} />}
    </Walk>
  )
}

function Choose({ walk, again, onDone }: { walk: WalkState; again: (why?: string) => void; onDone: (done: { username: string; inside: boolean }) => void }) {
  const router = useRouter()
  const [values, setValues] = useState({ password: '', confirm: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const form = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (Object.keys(errors).length) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [errors])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setMessage(null)
    try {
      const answer = await resetPassword({ token: walk.token, ...values })
      if (answer.ok) {
        forgetWalk('reset')
        const inside = (await signIn(answer.username, values.password)) === 'in'
        if (inside) router.prefetch('/account')
        onDone({ username: answer.username, inside })
        return
      }
      if (answer.over) {
        again(answer.message)
        return
      }
      setErrors(answer.errors ?? {})
      setMessage(answer.message ?? null)
    } catch {
      setMessage('We couldn’t reach the site. Check your connection and try again.')
    }
    setPending(false)
  }

  return (
    <form aria-busy={pending || undefined} className="flex flex-col gap-5 border border-t-0 border-sand-300 bg-sand-100/50 p-5 sm:p-7" noValidate onSubmit={submit} ref={form}>
      <p className="text-[15px] leading-relaxed text-ink-700">Choose a new password. Every other device will be signed out.</p>
      <NewPassword
        confirm={values.confirm}
        errors={errors}
        onChange={(field, value) => {
          setValues((now) => ({ ...now, [field]: value }))
          if (errors[field]) setErrors((now) => Object.fromEntries(Object.entries(now).filter(([key]) => key !== field)))
        }}
        password={values.password}
      />
      <div role="alert">
        {message ? (
          <p className="border border-coral-600/40 bg-coral-600/5 px-3.5 py-2.5 text-sm leading-relaxed text-coral-700">{message}</p>
        ) : null}
      </div>
      <SubmitButton className="min-h-12 w-full sm:w-fit" pending={pending} pendingLabel="Saving…">
        Save my new password
      </SubmitButton>
    </form>
  )
}

function Done({ username, inside }: { username: string; inside: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  return (
    <section className="border border-sand-300 bg-sand-100/50 p-6 sm:p-8">
      <h2 className="font-display text-2xl text-sea-950 outline-none" ref={heading} tabIndex={-1}>
        Your new password works
      </h2>
      <p className="mt-3 text-[15px] leading-relaxed text-ink-700">Your sign-in name, to write down somewhere safe:</p>
      <p className="mt-2 w-fit max-w-full border-2 border-dashed border-saffron-500 bg-saffron-100 px-4 py-2.5 font-mono text-xl text-ink-900 [overflow-wrap:anywhere]">
        {username}
      </p>
      <LinkButton className="mt-6" href={inside ? '/account' : '/login'} prefetch={false} variant="primary">
        {inside ? 'Go to your page' : 'Sign in'}
      </LinkButton>
    </section>
  )
}
