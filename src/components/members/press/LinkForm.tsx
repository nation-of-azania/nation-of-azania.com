'use client'

import { useActionState, useEffect, useRef, useState } from 'react'

import { handLinkIn, type PressFormState } from '@/app/(frontend)/account/press/actions'
import { LINK_LENGTHS } from '@/press/licence'

import { Field, FormStatus, SubmitButton } from '../FormControls'

type Name = keyof typeof LINK_LENGTHS

/**
 * Handing in a link, for a firm that publishes on its own website: the
 * headline and a line as Azeegle News would show them, and the address
 * they lead to. The server decides (src/collections/NewsLinks.ts), and its
 * words are shown at the field they are about; what was typed is kept.
 * Once it is taken the form is empty again and the link is in the list
 * below.
 */
export function LinkForm({ host }: { host: string | null }) {
  const [submission, setSubmission] = useState(0)
  const [edited, setEdited] = useState<Record<string, true>>({})
  const formRef = useRef<HTMLFormElement>(null)

  const [state, formAction, pending] = useActionState(async (previous: PressFormState, formData: FormData) => {
    const next = await handLinkIn(previous, formData)
    setSubmission((n) => n + 1)
    setEdited({})
    return next
  }, null)

  useEffect(() => {
    if (state && !state.ok && state.errors) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [state])

  const errorFor = (name: Name) => (edited[name] ? undefined : state?.errors?.[name])
  // Kept after a refusal; after a link is taken the fields start empty (the key below).
  const typed = (name: Name) => (state?.ok ? '' : (state?.typed?.[name] ?? ''))
  const touch = (name: Name) => () => setEdited((before) => (before[name] ? before : { ...before, [name]: true }))

  return (
    <form
      action={formAction}
      className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 border border-sand-300 bg-sand-100/50 p-6"
      key={state?.ok ? submission : 'open'}
      noValidate
      onSubmit={(event) => {
        if (pending) event.preventDefault()
      }}
      ref={formRef}
    >
      <Field
        autoComplete="off"
        defaultValue={typed('title')}
        error={errorFor('title')}
        hint={`The headline, as readers will see it. ${LINK_LENGTHS.title[0]} to ${LINK_LENGTHS.title[1]} characters.`}
        label="Headline"
        maxLength={LINK_LENGTHS.title[1]}
        name="title"
        onChange={touch('title')}
        required
      />
      <Field
        autoComplete="off"
        defaultValue={typed('line')}
        error={errorFor('line')}
        hint={`One line on what it is about. Up to ${LINK_LENGTHS.line[1]} characters. No pictures: Azeegle News shows text.`}
        label="A line under it"
        labelNote="optional"
        maxLength={LINK_LENGTHS.line[1]}
        name="line"
        onChange={touch('line')}
      />
      <Field
        autoComplete="off"
        defaultValue={typed('url')}
        error={errorFor('url')}
        hint={`The address of the article${host ? ` on ${host}` : ' on your website'}, starting with https://.`}
        inputMode="url"
        label="Address of the article"
        maxLength={LINK_LENGTHS.url[1]}
        name="url"
        onChange={touch('url')}
        placeholder="https://"
        required
        type="url"
      />
      <div>
        <FormStatus announceKey={submission} state={state} />
        <SubmitButton pending={pending} pendingLabel="Handing in…">
          Hand the link in
        </SubmitButton>
      </div>
    </form>
  )
}
