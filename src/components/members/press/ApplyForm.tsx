'use client'

import { type ReactNode, useActionState, useEffect, useId, useRef, useState } from 'react'

import { applyForLicence, type PressFormState } from '@/app/(frontend)/account/press/actions'
import { cn } from '@/blocks/components/shared'
import { LENGTHS, LINK_LENGTHS } from '@/press/licence'

import { Field, fieldClass, FormStatus, labelClass, SubmitButton } from '../FormControls'

/** The licence card on the page (./Licence.tsx): where the keyboard goes once an application is in. */
export const LICENCE_ID = 'your-licence'

type Name = keyof typeof LENGTHS
/** Every field of the form, by its input's name. */
type Asked = Name | 'outlet' | 'website'

const range = (name: Name) => `${LENGTHS[name][0]} to ${LENGTHS[name][1]} characters.`

/** A longer answer: label, hint, textarea and error, wired together as ../FormControls' Field wires an input. */
function Area({ label, hint, error, ...area }: { label: string; hint: ReactNode; error?: string } & Omit<React.ComponentProps<'textarea'>, 'id' | 'className'>) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label className={labelClass} htmlFor={id}>
        {label}
      </label>
      <p className="text-xs leading-relaxed text-ink-500" id={`${id}-hint`}>
        {hint}
      </p>
      <textarea
        aria-describedby={cn(error && `${id}-error`, `${id}-hint`)}
        aria-invalid={error ? true : undefined}
        className={cn(fieldClass, 'min-h-28 resize-y leading-relaxed')}
        id={id}
        {...area}
      />
      {error ? (
        <p className="text-xs font-medium leading-relaxed text-coral-700" id={`${id}-error`}>
          {error}
        </p>
      ) : null}
    </div>
  )
}

const OUTLET_CHOICES = [
  { value: 'azeegle', label: 'With Azeegle', text: 'You write your articles here and publish them yourself. They stand in your nation’s branch of Azeegle News.' },
  { value: 'website', label: 'On its own website', text: 'You publish at home and put up links here. Azeegle News shows them as links away to your website.' },
] as const

/**
 * The application for a press licence. The server decides (the collection's
 * own rules, src/collections/PressLicences.ts) and its words are shown at
 * the field they are about; what was typed is kept. When it is accepted the
 * page is read again and shows the application in the form's place, and the
 * keyboard is put there.
 */
export function ApplyForm({ player }: { player: string }) {
  const [submission, setSubmission] = useState(0)
  // Fields edited since the last submission: their error has been answered.
  const [edited, setEdited] = useState<Record<string, true>>({})
  const formRef = useRef<HTMLFormElement>(null)
  // Where the firm publishes; null until the server gives back what was chosen, or they choose.
  const [chosen, setChosen] = useState<'azeegle' | 'website' | null>(null)
  const outletId = useId()

  const [state, formAction, pending] = useActionState(async (previous: PressFormState, formData: FormData) => {
    const next = await applyForLicence(previous, formData)
    setSubmission((n) => n + 1)
    setEdited({})
    // The form is gone by then; this still runs.
    if (next?.ok) window.setTimeout(() => document.getElementById(LICENCE_ID)?.focus(), 150)
    return next
  }, null)

  useEffect(() => {
    if (state && !state.ok && state.errors) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [state])

  const errorFor = (name: Asked) => (edited[name] ? undefined : state?.errors?.[name])
  const typed = (name: Asked) => state?.typed?.[name] ?? ''
  const outlet = chosen ?? (state?.typed?.outlet === 'website' ? 'website' : 'azeegle')
  const touch = (name: Asked) => () => setEdited((before) => (before[name] ? before : { ...before, [name]: true }))

  return (
    <form
      action={formAction}
      className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 border border-sand-300 bg-sand-100/50 p-6"
      noValidate
      onSubmit={(event) => {
        if (pending) event.preventDefault()
      }}
      ref={formRef}
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-[repeat(2,minmax(0,1fr))]">
        <Field
          autoComplete="off"
          defaultValue={typed('name')}
          error={errorFor('name')}
          hint={`What the firm publishes as. ${range('name')} Not a name that could be taken for one of Azania’s own.`}
          label="Name of the firm"
          maxLength={LENGTHS.name[1]}
          name="name"
          onChange={touch('name')}
          required
        />
        <Field
          autoComplete="off"
          defaultValue={typed('home')}
          error={errorFor('home')}
          hint={`Where the firm is from. Readers see it. ${range('home')}`}
          label="Your nation"
          maxLength={LENGTHS.home[1]}
          name="home"
          onChange={touch('home')}
          required
        />
      </div>
      <Field
        autoComplete="off"
        defaultValue={typed('motto')}
        error={errorFor('motto')}
        hint={`One line that goes with the firm’s name. Up to ${LENGTHS.motto[1]} characters.`}
        label="Motto"
        labelNote="optional"
        maxLength={LENGTHS.motto[1]}
        name="motto"
        onChange={touch('motto')}
      />
      <fieldset aria-describedby={errorFor('outlet') ? `${outletId}-error` : undefined} className="min-w-0">
        <legend className={labelClass}>Where the firm publishes</legend>
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-[repeat(2,minmax(0,1fr))]">
          {OUTLET_CHOICES.map((choice) => (
            <label
              className="flex cursor-pointer items-start gap-3 border border-sand-300 bg-sand-50 p-4 has-[:checked]:border-sea-700 has-[:checked]:bg-sea-100/50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-saffron-500"
              key={choice.value}
            >
              <input
                checked={outlet === choice.value}
                className="mt-1 h-4 w-4 shrink-0 accent-sea-700 outline-none"
                name="outlet"
                onChange={() => {
                  setChosen(choice.value)
                  touch('outlet')()
                }}
                type="radio"
                value={choice.value}
              />
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold text-ink-900">{choice.label}</span>
                <span className="mt-0.5 block text-[13px] leading-relaxed text-ink-500">{choice.text}</span>
              </span>
            </label>
          ))}
        </div>
        {errorFor('outlet') ? (
          <p className="mt-1.5 text-xs font-medium leading-relaxed text-coral-700" id={`${outletId}-error`}>
            {errorFor('outlet')}
          </p>
        ) : null}
      </fieldset>
      {outlet === 'website' ? (
        <Field
          autoComplete="url"
          defaultValue={typed('website')}
          error={errorFor('website')}
          hint="The address of the firm’s website, starting with https://. Staff look at it, and readers are sent there."
          inputMode="url"
          label="Its website"
          maxLength={LINK_LENGTHS.url[1]}
          name="website"
          onChange={touch('website')}
          placeholder="https://"
          required
          type="url"
        />
      ) : null}
      <Area
        defaultValue={typed('covers')}
        error={errorFor('covers')}
        hint={`What the firm will write about. Readers see it. ${range('covers')}`}
        label="What it covers"
        maxLength={LENGTHS.covers[1]}
        name="covers"
        onChange={touch('covers')}
        required
      />
      <Area
        defaultValue={typed('people')}
        error={errorFor('people')}
        hint={`Who runs the firm and who will write. Only the Government’s staff see it. ${range('people')}`}
        label="Who runs it"
        maxLength={LENGTHS.people[1]}
        name="people"
        onChange={touch('people')}
        required
      />
      <p className="text-sm leading-relaxed text-ink-500">
        The licence would be given to <strong className="font-semibold text-ink-900">{player}</strong>, the player on your
        account, who is named as the publisher.
      </p>
      <p className="text-sm leading-relaxed text-ink-500">
        The licence is the one thing the Government decides. Once you have it, nobody reads what you publish first: each article or link is up at once, under the
        firm’s name, and each time you confirm that it says nothing negative about Azeegle directly.
      </p>
      <div>
        <FormStatus announceKey={submission} state={state} />
        <SubmitButton pending={pending} pendingLabel="Sending…">
          Send the application
        </SubmitButton>
      </div>
    </form>
  )
}
