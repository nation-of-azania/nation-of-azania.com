'use client'

import { useActionState, useEffect, useRef, useState } from 'react'

import { type AccountFormState, updateAccount } from '@/app/(frontend)/account/actions'
import { BedrockMark } from '@/components/site/BedrockMark'
import { BylineAvatar } from '@/components/site/BylineAvatar'
import { minecraftHeadUrl, type ResolvedByline } from '@/components/site/format'
import { BEDROCK_NAME, bedrockNameOf, JAVA_NAME } from '@/fields/minecraftName'
import { playerNames } from '@/maps/cartography'
import { isBedrockName } from '@/maps/players'

import { Field, FormStatus, labelClass, SubmitButton } from './FormControls'

type Props = {
  /** The display name on record. */
  name: string
  /** The Java name on record, or "" for none. */
  minecraftName: string
  /** The Bedrock name on record, with its dot, or "" for none. */
  bedrockName: string
  /** Both player names are set by admins alone: shown here, not edited (anyone but an admin). */
  playerNamesLocked?: boolean
}

/**
 * A value that trails the live one by a moment, so a head is only requested
 * once the typist pauses rather than for every letter of the name.
 */
function useSettled<T>(value: T, delayMs: number): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])
  return settled
}

/** What the byline preview says of its head: only a Java name brings one, from its skin. */
function headNoteFor(javaName: string): string {
  if (JAVA_NAME.test(javaName)) return `${javaName}’s head, from their skin on Rulercraft.`
  return javaName
    ? 'Not a Java name yet, so your initials stand in.'
    : 'Only a Java name brings a head, so your initials stand in.'
}

/**
 * The resident's display name and the names they play under (Java, Bedrock or
 * both), with the credit any of the publications would print for them drawn
 * live above the fields: the name as typed, and the head for the Java name
 * once it is one. The page is re-rendered by the action on success, so
 * the header and standing follow the saved details.
 */
export function DetailsForm({
  name: savedName,
  minecraftName: savedMinecraftName,
  bedrockName: savedBedrockName,
  playerNamesLocked = false,
}: Props) {
  const [name, setName] = useState(savedName)
  const [minecraftName, setMinecraftName] = useState(savedMinecraftName)
  const [bedrockName, setBedrockName] = useState(savedBedrockName)
  const [submission, setSubmission] = useState(0)
  // Fields edited since the last submission: their error has been answered.
  const [edited, setEdited] = useState<Record<string, true>>({})
  const formRef = useRef<HTMLFormElement>(null)

  const [state, formAction, pending] = useActionState(
    async (previous: AccountFormState, formData: FormData) => {
      const next = await updateAccount(previous, formData)
      // Kept with its dot, so shown with it from here on.
      if (next?.ok) setBedrockName((typed) => bedrockNameOf(typed) ?? '')
      setSubmission((n) => n + 1)
      setEdited({})
      return next
    },
    null,
  )
  const errorFor = (field: string) => (edited[field] ? undefined : state?.errors?.[field])

  // After a failed submission, take the reader to the first field at fault:
  // its label, value and error are then read together.
  useEffect(() => {
    if (state && !state.ok && state.errors) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    }
  }, [state])

  // The Bedrock name as it would be kept: a dot left out is no change.
  const keptBedrockName = bedrockNameOf(bedrockName) ?? ''
  const dirty =
    name.trim() !== savedName ||
    minecraftName.trim() !== savedMinecraftName ||
    keptBedrockName !== savedBedrockName
  // "Saved." gives way to "Unsaved changes" as soon as the details differ again.
  const shownState = state?.ok && dirty ? null : state

  // The credit as a byline would set it. The head waits for the typing to
  // settle; the name does not, since it costs nothing to redraw.
  const settledMinecraftName = useSettled(minecraftName.trim(), 400)
  const headName = JAVA_NAME.test(settledMinecraftName) ? settledMinecraftName : null
  const preview: ResolvedByline = {
    name: name.trim() || savedName,
    avatar: headName ? { url: minecraftHeadUrl(headName), alt: '', pixelated: true } : undefined,
  }
  const headNote = headNoteFor(settledMinecraftName)

  return (
    <section
      id="your-details"
      aria-labelledby="your-details-heading"
      className="border border-sand-300 bg-sand-100/50 p-6"
    >
      <h3 id="your-details-heading" className="text-[11px] uppercase tracking-[0.2em] text-saffron-600">
        Your details
      </h3>
      <p className="mt-2 text-xs leading-relaxed text-ink-500">
        How the Register and every publication name you. Byline profiles that carry your
        Java name follow it when it changes.
      </p>

      {/* The specimen: the byline, as it would be set on an article — in the Register's own dress, whichever publication prints it. */}
      <div className="mt-5 border border-sand-300 bg-sand-50 px-4 py-3.5">
        <p className="text-[10px] uppercase tracking-[0.2em] text-ink-400">Your byline, as it will be credited</p>
        <div className="mt-3 flex items-center gap-3.5">
          <BylineAvatar byline={preview} size={48} tone="gazette" />
          <div className="min-w-0">
            <p className="truncate font-display text-lg leading-tight text-sea-950">
              <span className="italic text-ink-500">By </span>
              {preview.name}
            </p>
            <p className="mt-1 text-xs leading-snug text-ink-500">{headNote}</p>
          </div>
        </div>
      </div>

      <form
        ref={formRef}
        action={formAction}
        aria-busy={pending || undefined}
        onSubmit={(event) => {
          if (pending) event.preventDefault()
        }}
        noValidate
        className="mt-6 flex flex-col gap-5"
      >
        <Field
          label="Display name"
          hint="Shown here, and on anything you write without a byline."
          name="name"
          type="text"
          autoComplete="nickname"
          required
          maxLength={60}
          value={name}
          onChange={(event) => {
            setName(event.target.value)
            setEdited((fields) => ({ ...fields, name: true }))
          }}
          error={errorFor('name')}
        />
        {playerNamesLocked ? (
          <LockedPlayerNames names={playerNames({ minecraftName: savedMinecraftName, bedrockName: savedBedrockName })} />
        ) : (
          <>
            <Field
              label="Java name"
              labelNote="optional"
              hint="If you play on a computer; your head on bylines comes with it. 3–16 letters, digits or underscores."
              name="minecraftName"
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={17}
              value={minecraftName}
              onChange={(event) => {
                setMinecraftName(event.target.value)
                setEdited((fields) => ({ ...fields, minecraftName: true }))
              }}
              error={errorFor('minecraftName')}
            />
            <Field
              label="Bedrock name"
              labelNote="optional"
              hint={
                <>
                  If you play on a phone, tablet or console. The map writes it with a dot in front,{' '}
                  {keptBedrockName !== bedrockName.trim() && BEDROCK_NAME.test(keptBedrockName) ? (
                    <>
                      so it’s kept as{' '}
                      <span className="font-semibold text-sea-800 [overflow-wrap:anywhere]">{keptBedrockName}</span>
                    </>
                  ) : (
                    'added if you leave it out.'
                  )}
                </>
              }
              name="bedrockName"
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={17}
              value={bedrockName}
              onChange={(event) => {
                setBedrockName(event.target.value)
                setEdited((fields) => ({ ...fields, bedrockName: true }))
              }}
              error={errorFor('bedrockName')}
            />
          </>
        )}

        <div>
          <FormStatus state={shownState} announceKey={submission} />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <SubmitButton pending={pending} pendingLabel="Saving…" className="w-full sm:w-auto">
              Save details
            </SubmitButton>
            {dirty && !pending ? (
              <span className="text-xs text-saffron-600">Unsaved changes</span>
            ) : null}
          </div>
        </div>
      </form>
    </section>
  )
}

/**
 * The names someone plays under, for anyone who may not change them: admins
 * alone do, as they decide the towns someone may draw in on Azania Maps. Both
 * have their place even when empty, so a reader learns there's one to ask
 * for.
 */
function LockedPlayerNames({ names }: { names: string[] }) {
  const editions = [
    { label: 'Java name', names: names.filter((name) => !isBedrockName(name)) },
    { label: 'Bedrock name', names: names.filter(isBedrockName) },
  ]
  return (
    <div className="flex flex-col gap-2.5">
      {/* Side by side where the longest name fits (17 characters), one above the other where it doesn't. */}
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(10.5rem,1fr))] gap-x-5 gap-y-4">
        {editions.map((edition) => (
          <div key={edition.label} className="flex flex-col gap-1.5">
            <dt className={labelClass}>{edition.label}</dt>
            {edition.names.length > 0 ? (
              edition.names.map((name) => (
                <dd key={name} className="font-mono text-[15px] text-ink-700">
                  {name}
                  {isBedrockName(name) ? <BedrockMark said /> : null}
                </dd>
              ))
            ) : (
              <dd className="text-[15px] text-ink-500">None on record</dd>
            )}
          </div>
        ))}
      </dl>
      <p className="text-xs leading-relaxed text-ink-500">
        Set by an administrator, as the towns these names live in decide where you may draw on Azania
        Maps. Ask one to add or change a name.
      </p>
    </div>
  )
}
