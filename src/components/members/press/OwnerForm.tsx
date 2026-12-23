'use client'

import Link from 'next/link'
import { useActionState, useId, useState } from 'react'

import { nameOwner, type PressFormState } from '@/app/(frontend)/account/press/actions'
import { cn } from '@/blocks/components/shared'
import type { OwnLicence, PressOffice } from '@/lib/pressOffice'

import { fieldClass, FormStatus, labelClass, SubmitButton } from '../FormControls'

const textLink = 'font-medium text-sea-700 underline decoration-sea-700/30 underline-offset-[3px] hover:text-sea-900'
const DESK = '/business/desk'

/**
 * Which company owns the paper, in the licence's box: said to everyone who
 * may read the box, and whoever holds the licence sets, changes or clears
 * it. It's optional, and only a company they keep can be chosen: that is
 * its keeper's word for it. A company handed on since still owns the paper,
 * so it stays in the list, marked, and is never changed by just saving.
 * What became of a save is announced below the button.
 */
export function OwnerForm({
  owner,
  companies,
  mayName,
  waiting,
  firm,
}: {
  owner: OwnLicence['owner']
  companies: PressOffice['companies']
  mayName: boolean
  /** Applied for, not granted yet: nothing of it is shown to readers so far. */
  waiting: boolean
  firm: string
}) {
  const id = useId()
  const [submission, setSubmission] = useState(0)
  const [state, formAction, pending] = useActionState(async (previous: PressFormState, formData: FormData) => {
    const next = await nameOwner(previous, formData)
    setSubmission((n) => n + 1)
    return next
  }, null)

  // Nothing to say to someone who only writes for a paper that names nobody.
  if (!mayName && !owner) return null

  /** Handed to someone else since: it still owns the paper, but once cleared it's no longer theirs to choose. */
  const handedOn = owner !== null && !companies.some((company) => company.id === owner.id)
  const choice = companies.length > 0 || owner !== null

  return (
    <div className="mt-6 border-t border-sand-300 pt-5">
      <h4 className={labelClass} id={`${id}-h`}>
        Owned by
      </h4>

      {owner ? (
        <p className="mt-1 text-[15px] leading-relaxed text-ink-900 [overflow-wrap:anywhere]">
          {owner.open ? (
            <Link className={cn(textLink, 'font-semibold')} href={owner.href} prefetch={false}>
              {owner.name}
            </Link>
          ) : (
            <span className="font-semibold">{owner.name}</span>
          )}
          {owner.open ? ', a company in the register of Azeegle Business.' : null}
        </p>
      ) : (
        <p className="mt-1 text-[15px] leading-relaxed text-ink-900">No company. That’s fine: naming one is optional.</p>
      )}

      {owner && !owner.open ? (
        <p className="mt-2 max-w-2xl border-l-4 border-saffron-500 bg-saffron-500/10 px-4 py-2.5 text-sm leading-relaxed text-ink-900 [overflow-wrap:anywhere]">
          <strong className="font-semibold">Readers aren’t told.</strong> {owner.name} is closed or no longer in the
          register, so the paper is shown without an owner. If the company reopens, its name shows again.
        </p>
      ) : owner ? (
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-500">
          {waiting
            ? `Once the licence is granted, readers see this beside ${firm}’s name in Azeegle News, and the company’s page lists the paper.`
            : `Readers see this beside ${firm}’s name in Azeegle News, and the company’s page lists the paper.`}{' '}
          Who owns the company is said in the register, so others can have a share in the paper through it.
        </p>
      ) : null}

      {mayName ? (
        choice ? (
          <form
            action={formAction}
            aria-labelledby={`${id}-h`}
            className="mt-4 max-w-xl"
            // Read again after a save: the list starts from what is true now.
            key={`${owner?.id ?? 'none'}-${submission}`}
            onSubmit={(event) => {
              if (pending) event.preventDefault()
            }}
          >
            <label className={labelClass} htmlFor={`${id}-c`}>
              {owner ? 'Change the owner' : 'Name the company that owns it'}
            </label>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-500" id={`${id}-hint`}>
              {owner
                ? 'One of the companies you keep, or none.'
                : `One of the companies you keep. Readers then see whose ${firm} is${waiting ? ', once the licence is granted' : ''}, and the company’s page lists the paper. Who owns the company is said in the register, so others can have a share in the paper through it.`}
              {handedOn
                ? owner.open
                  ? ` You no longer keep ${owner.name}. It still owns the paper for as long as you leave it; once you change it, you can’t choose it again.`
                  : ` ${owner.name} stays named here for as long as you leave it, and can’t be chosen again while it’s out of the register.`
                : null}
            </p>
            <div className="mt-1.5 flex flex-wrap items-stretch gap-2.5">
              <select
                aria-describedby={`${id}-hint`}
                className={cn(fieldClass, 'min-h-11 min-w-0 flex-1 basis-56')}
                defaultValue={owner ? String(owner.id) : ''}
                id={`${id}-c`}
                name="company"
              >
                {/* Not theirs to choose any more, so it's offered only as what already stands. */}
                {handedOn ? <option value={owner.id}>Keep {owner.name}</option> : null}
                <option value="">No company</option>
                {companies.map((company) => (
                  <option key={company.id} value={company.id}>
                    {company.name}
                  </option>
                ))}
              </select>
              <SubmitButton className="min-h-11" pending={pending} pendingLabel="Saving…">
                Save
              </SubmitButton>
            </div>
            {companies.length === 0 ? (
              <p className="mt-2 text-xs leading-relaxed text-ink-500">
                You keep no company of your own at the moment. You can{' '}
                <Link className={textLink} href={DESK} prefetch={false}>
                  found one at the desk of Azeegle Business
                </Link>
                .
              </p>
            ) : null}
            <div className="mt-3 [&_p]:mb-0">
              <FormStatus announceKey={submission} state={state} />
            </div>
          </form>
        ) : (
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-500">
            If a company owns {firm}, you can say so here, and readers see whose the paper is. It has to be a company
            you keep in the register: you can{' '}
            <Link className={textLink} href={DESK} prefetch={false}>
              found one for the paper at the desk of Azeegle Business
            </Link>
            , or have someone hand theirs over to you. Who owns the company is said in the register, so others can
            have a share in the paper through it.
          </p>
        )
      ) : null}
    </div>
  )
}
