'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type FormEvent } from 'react'

import { companyHref, DESK_PATH, REASON_MAX, ROLE_MAX, TRADES, type CompanyMark } from '@/business/rules'
import type { BusinessAct } from '@/lib/business'
import type { Desk as DeskData, DeskCompany, DeskTie } from '@/lib/businessPages'

import { Head } from '../Player'
import { Shopfront } from '../Shopfront'
import { CARD, CHIP, CHIP_WARN, day, H2, INPUT, PILL, PILL_SOFT, QUIET, TAG } from '../ui'
import { act, type Refused } from './act'

/**
 * The desk: everything one account does with its companies, each a request
 * to /business/act and then the page read again. First what waits for the
 * reader's word, then their companies, then where they're named.
 *
 * After each act the result is said in a live region and the focus goes to
 * the company it was about (or to the result, when that's gone), so a
 * keyboard never ends up at the top of the page. What can't be undone asks
 * first, in place.
 */

type Run = (name: BusinessAct, sent: Record<string, unknown>, done: string, focus?: string) => Promise<Refused | null>
const DeskContext = createContext<{ run: Run; busy: boolean }>({ run: async () => null, busy: false })
const useDesk = () => useContext(DeskContext)

/** Every company someone could name as an owner: the registered ones. */
export type Holder = { id: number; name: string }

const WARN = 'text-[#a3321c]'

function Fault({ refused, id }: { refused: Refused | null; id?: string }) {
  return refused ? (
    <p className={`mt-2 text-[15px] font-semibold ${WARN}`} id={id} role="alert">
      {refused.message}
    </p>
  ) : null
}

/** A press that asks first, in place: the question and its two answers take the button's spot. Escape says no. */
function Sure({
  label,
  question,
  yes,
  warn = true,
  onYes,
  children,
}: {
  label: string
  question: string
  yes: string
  warn?: boolean
  onYes: (reason: string) => Promise<Refused | null>
  /** A reason to give with it: its label. */
  children?: string
}) {
  const { busy } = useDesk()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [refused, setRefused] = useState<Refused | null>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const first = useRef<HTMLElement | null>(null)
  const id = useId()
  useEffect(() => {
    if (open) first.current?.focus()
  }, [open])
  const close = () => {
    setOpen(false)
    setRefused(null)
    requestAnimationFrame(() => opener.current?.focus())
  }
  if (!open) {
    return (
      <button className={warn ? CHIP_WARN : CHIP} onClick={() => setOpen(true)} ref={opener} type="button">
        {label}
      </button>
    )
  }
  return (
    <form
      className="az-arrive-row w-full rounded-xl border-2 border-dashed border-[#e3a99c] bg-[#fff8f6] p-3.5"
      onKeyDown={(event) => {
        if (event.key === 'Escape') close()
      }}
      onSubmit={async (event) => {
        event.preventDefault()
        const said = await onYes(reason)
        if (said) setRefused(said)
        else setOpen(false)
      }}
    >
      <p className="font-semibold" id={`${id}-q`}>
        {question}
      </p>
      {children ? (
        <div className="mt-2.5">
          <label className="block text-[15px] font-semibold" htmlFor={`${id}-why`}>
            {children}
          </label>
          <textarea
            aria-describedby={refused ? `${id}-e` : undefined}
            aria-invalid={refused?.field === 'reason' || undefined}
            className={`${INPUT} mt-1.5 min-h-24`}
            id={`${id}-why`}
            maxLength={REASON_MAX}
            onChange={(event) => setReason(event.target.value)}
            ref={(node) => {
              first.current = node
            }}
            required
            value={reason}
          />
        </div>
      ) : null}
      <Fault id={`${id}-e`} refused={refused} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          aria-describedby={`${id}-q`}
          className={`${CHIP_WARN} !border-[#a3321c] !bg-[#a3321c] !text-white`}
          disabled={busy}
          ref={(node) => {
            if (!children) first.current = node
          }}
          type="submit"
        >
          {yes}
        </button>
        <button className={CHIP} onClick={close} type="button">
          No, leave it
        </button>
      </div>
    </form>
  )
}

function Mini({ company, closed }: { company: CompanyMark; closed?: boolean }) {
  return <Shopfront awning={company.awning} className="h-10 w-auto shrink-0" closed={closed} low sign={company.sign} trade={company.trade} />
}

const termsOf = ({ kind, share, role }: { kind: 'owner' | 'staff'; share: number | null; role: string | null }): string =>
  [kind === 'owner' ? (share !== null ? `owner of ${share}%` : 'an owner') : 'one of its people', role ? `as “${role}”` : null].filter(Boolean).join(', ')

// ── What waits for their word ──────────────────────────────────────────────

function Waiting({ desk }: { desk: DeskData }) {
  const { run, busy } = useDesk()
  const [refused, setRefused] = useState<{ key: string; refused: Refused } | null>(null)
  const go = async (key: string, ...args: Parameters<Run>) => {
    const said = await run(...args)
    setRefused(said ? { key, refused: said } : null)
  }
  return (
    <ul className="mt-5 grid gap-4">
      {desk.asked.map((line) => (
        <li className={`${CARD} az-arrive-row flex flex-wrap items-center gap-x-4 gap-y-3 p-4`} key={`t${line.tie}`}>
          <Mini company={line.company} />
          <div className="min-w-0 flex-1 basis-60">
            <p className="text-lg leading-snug [overflow-wrap:anywhere]">
              <Link className="font-semibold text-azeegle-sea underline decoration-azeegle-sky decoration-2 underline-offset-4" href={companyHref(line.company.slug)} prefetch={false}>
                {line.company.name}
              </Link>{' '}
              would like to name <strong>{line.as}</strong> {termsOf(line)}.
            </p>
            <p className={`text-[15px] ${QUIET}`}>Nothing is shown on its page until you agree.</p>
            <Fault refused={refused?.key === `t${line.tie}` ? refused.refused : null} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              className={PILL}
              disabled={busy}
              onClick={() => go(`t${line.tie}`, 'agree', { tie: line.tie, share: line.share, role: line.role }, `Agreed: ${line.as} is on ${line.company.name}’s page now.`, 'named')}
              type="button"
            >
              Agree
            </button>
            <button className={PILL_SOFT} disabled={busy} onClick={() => go(`t${line.tie}`, 'drop', { tie: line.tie }, `Declined. ${line.company.name} has been told nothing, as is polite.`, 'waiting')} type="button">
              Decline
            </button>
          </div>
        </li>
      ))}
      {desk.offered.map((company) => (
        <li className={`${CARD} az-arrive-row flex flex-wrap items-center gap-x-4 gap-y-3 p-4`} key={`o${company.id}`}>
          <Mini company={company} />
          <div className="min-w-0 flex-1 basis-60">
            <p className="text-lg leading-snug [overflow-wrap:anywhere]">
              <Link className="font-semibold text-azeegle-sea underline decoration-azeegle-sky decoration-2 underline-offset-4" href={companyHref(company.slug)} prefetch={false}>
                {company.name}
              </Link>{' '}
              is being handed to you.
            </p>
            <p className={`text-[15px] ${QUIET}`}>Take it and you keep its page: its words, its owners and its people.</p>
            <Fault refused={refused?.key === `o${company.id}` ? refused.refused : null} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={PILL} disabled={busy} onClick={() => go(`o${company.id}`, 'take', { id: company.id }, `${company.name} is yours to keep now.`, `co-${company.id}`)} type="button">
              Take it
            </button>
            <button className={PILL_SOFT} disabled={busy} onClick={() => go(`o${company.id}`, 'unoffer', { id: company.id }, 'Declined. It stays with whoever keeps it.', 'waiting')} type="button">
              No, thanks
            </button>
          </div>
        </li>
      ))}
      {desk.waiting.map((company) => (
        <li className={`${CARD} az-arrive-row p-4 sm:p-5`} key={`w${company.id}`}>
          <p className={`${TAG} !bg-azeegle-sky`}>For the Government</p>
          <div className="mt-3 flex flex-wrap items-start gap-x-5 gap-y-3">
            <Shopfront awning={company.awning} className="h-auto w-36 shrink-0 rounded-xl bg-azeegle-haze px-3 pt-2" sign={company.sign} trade={company.trade} />
            <div className="min-w-0 flex-1 basis-64">
              <h3 className="font-azeegle text-2xl font-medium leading-tight [overflow-wrap:anywhere]">{company.name}</h3>
              {company.motto ? <p className="mt-1 text-lg [overflow-wrap:anywhere]">{company.motto}</p> : null}
              <p className={`mt-1.5 text-[15px] ${QUIET}`}>
                {TRADES[company.trade]}
                {company.town ? ` · ${company.town}` : ''} · asked for{company.askedBy ? ` by ${company.askedBy}` : ''} on {day(company.askedAt)}
              </p>
              {company.about ? <p className="mt-2.5 max-w-2xl whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]">{company.about}</p> : null}
            </div>
          </div>
          <Fault refused={refused?.key === `w${company.id}` ? refused.refused : null} />
          <div className="mt-4 flex flex-wrap items-start gap-2">
            <button className={PILL} disabled={busy} onClick={() => go(`w${company.id}`, 'register', { id: company.id }, `${company.name} is registered and on the street.`, 'waiting')} type="button">
              Register it
            </button>
            <Sure
              label="Refuse"
              onYes={(reason) => run('refuse', { id: company.id, reason }, `${company.name} was refused, with your reason.`, 'waiting')}
              question={`Refuse ${company.name}? Its keeper reads why, and may change it and ask again.`}
              yes="Refuse it"
            >
              Why not?
            </Sure>
          </div>
        </li>
      ))}
    </ul>
  )
}

// ── A company one keeps ────────────────────────────────────────────────────

function TieRow({ tie, company }: { tie: DeskTie; company: DeskCompany }) {
  const { run, busy } = useDesk()
  const [editing, setEditing] = useState(false)
  const [share, setShare] = useState(tie.share === null ? '' : String(tie.share))
  const [role, setRole] = useState(tie.role ?? '')
  const [refused, setRefused] = useState<Refused | null>(null)
  const id = useId()
  const name = tie.player ?? tie.company?.name ?? 'A company that’s gone'
  const focus = `co-${company.id}`
  const save = async (event: FormEvent) => {
    event.preventDefault()
    const said = await run('change', { tie: tie.id, share: share.trim(), role }, tie.mine ? `Changed for ${name}.` : `Changed. ${name} is asked to agree again.`, focus)
    setRefused(said)
    if (!said) setEditing(false)
  }
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {tie.player ? <Head name={tie.player} size={32} /> : tie.company ? <Mini company={tie.company} /> : null}
        <div className="min-w-0 flex-1 basis-40">
          <p className="font-semibold [overflow-wrap:anywhere]">
            {name}
            {tie.share !== null ? <span className="ml-2 font-azeegle text-lg font-medium tabular-nums">{tie.share}%</span> : null}
          </p>
          <p className={`text-[15px] [overflow-wrap:anywhere] ${QUIET}`}>
            {tie.role ?? (tie.kind === 'owner' ? 'Owner' : 'Works here')}
            {tie.agreed ? '' : ' · hasn’t answered yet, so not on the page'}
          </p>
        </div>
        {editing ? null : (
          <div className="flex flex-wrap gap-2">
            <button aria-label={`Change what’s said of ${name}`} className={CHIP} onClick={() => setEditing(true)} type="button">
              Change
            </button>
            <Sure
              label="Remove"
              onYes={() => run('drop', { tie: tie.id }, `${name} is no longer named at ${company.name}.`, focus)}
              question={`Take ${name} off ${company.name}?`}
              yes="Remove"
            />
          </div>
        )}
      </div>
      {editing ? (
        <form className="az-arrive-row mt-3 grid gap-3 rounded-xl bg-azeegle-haze p-3.5 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:items-end" onSubmit={save}>
          {tie.kind === 'owner' ? (
            <div>
              <label className="block text-[15px] font-semibold" htmlFor={`${id}-s`}>
                Share, %
              </label>
              <input
                aria-invalid={refused?.field === 'share' || undefined}
                autoFocus
                className={`${INPUT} mt-1`}
                id={`${id}-s`}
                inputMode="numeric"
                onChange={(event) => setShare(event.target.value)}
                placeholder="Not said"
                value={share}
              />
            </div>
          ) : null}
          <div className={tie.kind === 'owner' ? '' : 'sm:col-span-2'}>
            <label className="block text-[15px] font-semibold" htmlFor={`${id}-r`}>
              Role
            </label>
            <input
              aria-invalid={refused?.field === 'role' || undefined}
              autoFocus={tie.kind !== 'owner'}
              className={`${INPUT} mt-1`}
              id={`${id}-r`}
              maxLength={ROLE_MAX}
              onChange={(event) => setRole(event.target.value)}
              placeholder={tie.kind === 'owner' ? 'Founder, partner…' : 'Baker, digger, taster…'}
              value={role}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={`${CHIP} !border-azeegle-sea !bg-azeegle-sea !text-white`} disabled={busy} type="submit">
              Save
            </button>
            <button
              className={CHIP}
              onClick={() => {
                setEditing(false)
                setRefused(null)
              }}
              type="button"
            >
              Cancel
            </button>
          </div>
          <div className="sm:col-span-3">
            {tie.agreed && !tie.mine ? <p className={`text-[15px] ${QUIET}`}>They agreed to what it says now, so a change asks them again.</p> : null}
            <Fault refused={refused} />
          </div>
        </form>
      ) : null}
    </li>
  )
}

function NameSomeone({ company, holders }: { company: DeskCompany; holders: Holder[] }) {
  const { run, busy } = useDesk()
  const [kind, setKind] = useState<'owner' | 'staff' | null>(null)
  const [who, setWho] = useState<'player' | 'company'>('player')
  const [player, setPlayer] = useState('')
  const [holder, setHolder] = useState('')
  const [share, setShare] = useState('')
  const [role, setRole] = useState('')
  const [refused, setRefused] = useState<Refused | null>(null)
  const id = useId()
  const openers = useRef<HTMLDivElement>(null)
  const taken = new Set(company.ties.flatMap((tie) => (tie.company ? [tie.company.id] : [])))
  const choices = holders.filter((choice) => choice.id !== company.id && !taken.has(choice.id))
  const left = 100 - company.ties.reduce((sum, tie) => sum + (tie.kind === 'owner' ? (tie.share ?? 0) : 0), 0)

  const close = () => {
    setKind(null)
    setRefused(null)
    setPlayer('')
    setHolder('')
    setShare('')
    setRole('')
    requestAnimationFrame(() => openers.current?.querySelector('button')?.focus())
  }
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const byCompany = kind === 'owner' && who === 'company'
    const named = byCompany ? (choices.find((choice) => String(choice.id) === holder)?.name ?? 'That company') : player.trim()
    const said = await run(
      'name',
      { id: company.id, kind, role, ...(kind === 'owner' ? { share: share.trim() } : {}), ...(byCompany ? { holder: Number(holder) } : { player: player.trim() }) },
      `${named} is named. If it isn’t yours to speak for, they’re asked to agree first.`,
      `co-${company.id}`,
    )
    setRefused(said)
    if (said) {
      const field = said.field === 'holder' ? 'h' : said.field === 'share' ? 's' : said.field === 'role' ? 'r' : 'p'
      form.querySelector<HTMLElement>(`#${CSS.escape(`${id}-${field}`)}`)?.focus()
    } else close()
  }

  if (!kind) {
    return (
      <div className="mt-3 flex flex-wrap gap-2" ref={openers}>
        <button className={CHIP} onClick={() => setKind('owner')} type="button">
          <span aria-hidden="true">+</span> Name an owner
        </button>
        <button className={CHIP} onClick={() => setKind('staff')} type="button">
          <span aria-hidden="true">+</span> Name someone who works here
        </button>
      </div>
    )
  }
  const fault = (field: string) => (refused && (refused.field ?? 'player') === field ? { 'aria-invalid': true, 'aria-describedby': `${id}-e` } : {})
  return (
    <form className="az-arrive-row mt-3 rounded-xl bg-azeegle-haze p-4" onSubmit={submit}>
      <h4 className="font-azeegle text-lg font-medium">{kind === 'owner' ? 'Name an owner' : 'Name someone who works here'}</h4>
      {kind === 'owner' && choices.length ? (
        <fieldset className="mt-2.5">
          <legend className="sr-only">Who owns it</legend>
          <div className="flex flex-wrap gap-2">
            {(['player', 'company'] as const).map((option) => (
              <label
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-2 border-azeegle-sky bg-white px-4 text-[15px] font-semibold has-checked:border-azeegle-sea has-checked:bg-azeegle-sea has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-azeegle-ink"
                key={option}
              >
                <input checked={who === option} className="sr-only" name={`${id}-who`} onChange={() => setWho(option)} type="radio" />
                {option === 'player' ? 'A player' : 'A company'}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {kind === 'owner' && who === 'company' && choices.length ? (
          <div className="sm:col-span-2">
            <label className="block text-[15px] font-semibold" htmlFor={`${id}-h`}>
              Which company
            </label>
            <select autoFocus className={`${INPUT} mt-1`} id={`${id}-h`} onChange={(event) => setHolder(event.target.value)} required value={holder} {...fault('holder')}>
              <option value="">Choose one from the register</option>
              {choices.map((choice) => (
                <option key={choice.id} value={choice.id}>
                  {choice.name}
                </option>
              ))}
            </select>
            <p className={`mt-1 text-[15px] ${QUIET}`}>Whoever keeps that company agrees for it. One of your own agrees at once.</p>
          </div>
        ) : (
          <div className="sm:col-span-2">
            <label className="block text-[15px] font-semibold" htmlFor={`${id}-p`}>
              Their name in the game
            </label>
            <input
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              autoFocus
              className={`${INPUT} mt-1`}
              id={`${id}-p`}
              maxLength={17}
              onChange={(event) => setPlayer(event.target.value)}
              required
              spellCheck={false}
              value={player}
              {...fault('player')}
            />
            <p className={`mt-1 text-[15px] ${QUIET}`}>A Bedrock name starts with a dot. They’re asked first, and appear once they agree.</p>
          </div>
        )}
        {kind === 'owner' ? (
          <div>
            <label className="block text-[15px] font-semibold" htmlFor={`${id}-s`}>
              Share, in per cent <span className={`font-normal ${QUIET}`}>(if you like)</span>
            </label>
            <input className={`${INPUT} mt-1`} id={`${id}-s`} inputMode="numeric" onChange={(event) => setShare(event.target.value)} placeholder={left > 0 ? `Up to ${left}` : 'All spoken for'} value={share} {...fault('share')} />
          </div>
        ) : null}
        <div className={kind === 'owner' ? '' : 'sm:col-span-2'}>
          <label className="block text-[15px] font-semibold" htmlFor={`${id}-r`}>
            Role <span className={`font-normal ${QUIET}`}>(if you like)</span>
          </label>
          <input className={`${INPUT} mt-1`} id={`${id}-r`} maxLength={ROLE_MAX} onChange={(event) => setRole(event.target.value)} placeholder={kind === 'owner' ? 'Founder, partner…' : 'Baker, digger, taster…'} value={role} {...fault('role')} />
        </div>
      </div>
      <Fault id={`${id}-e`} refused={refused} />
      <div className="mt-4 flex flex-wrap gap-2">
        <button className={PILL} disabled={busy} type="submit">
          Name them
        </button>
        <button className={PILL_SOFT} onClick={close} type="button">
          Cancel
        </button>
      </div>
    </form>
  )
}

function HandOver({ company }: { company: DeskCompany }) {
  const { run, busy } = useDesk()
  const [open, setOpen] = useState(false)
  const [player, setPlayer] = useState('')
  const [refused, setRefused] = useState<Refused | null>(null)
  const id = useId()
  const focus = `co-${company.id}`
  if (company.offeredTo) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-azeegle-glow px-4 py-3">
        <p className="min-w-0 flex-1 basis-56 [overflow-wrap:anywhere]">
          Offered to <strong>{company.offeredTo}</strong>, who hasn’t answered yet. It’s yours until they take it.
        </p>
        <button className={CHIP} disabled={busy} onClick={() => run('unoffer', { id: company.id }, 'The offer is taken back.', focus)} type="button">
          Take the offer back
        </button>
      </div>
    )
  }
  if (!open) {
    return (
      <button className={CHIP} onClick={() => setOpen(true)} type="button">
        Hand it to someone
      </button>
    )
  }
  return (
    <form
      className="az-arrive-row w-full rounded-xl bg-azeegle-haze p-4"
      onSubmit={async (event) => {
        event.preventDefault()
        const said = await run('offer', { id: company.id, player: player.trim() }, `${company.name} is offered to ${player.trim()}. It’s theirs once they take it.`, focus)
        setRefused(said)
        if (!said) setOpen(false)
      }}
    >
      <label className="block font-semibold" htmlFor={`${id}-p`}>
        Hand {company.name} to which player?
      </label>
      <p className={`text-[15px] ${QUIET}`}>They get an offer at their desk. Until they take it, it stays yours and you can take the offer back.</p>
      <input
        aria-describedby={refused ? `${id}-e` : undefined}
        aria-invalid={Boolean(refused) || undefined}
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        autoFocus
        className={`${INPUT} mt-2 max-w-sm`}
        id={`${id}-p`}
        maxLength={17}
        onChange={(event) => setPlayer(event.target.value)}
        placeholder="Their name in the game"
        required
        spellCheck={false}
        value={player}
      />
      <Fault id={`${id}-e`} refused={refused} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button className={`${CHIP} !border-azeegle-sea !bg-azeegle-sea !text-white`} disabled={busy} type="submit">
          Offer it
        </button>
        <button className={CHIP} onClick={() => setOpen(false)} type="button">
          Cancel
        </button>
      </div>
    </form>
  )
}

const STATE_TAG: Record<DeskCompany['state'], { label: string; tone: string }> = {
  asked: { label: 'Waiting for the Government', tone: '!bg-azeegle-sky' },
  registered: { label: 'Registered', tone: '' },
  refused: { label: 'Refused', tone: '!bg-[#fbe3dd]' },
  closed: { label: 'Closed', tone: '!bg-[#e6edf1]' },
  struck: { label: 'Struck from the register', tone: '!bg-[#fbe3dd]' },
}

function Kept({ company, holders, staff }: { company: DeskCompany; holders: Holder[]; staff: boolean }) {
  const { run, busy } = useDesk()
  const [refused, setRefused] = useState<Refused | null>(null)
  const focus = `co-${company.id}`
  const open = company.state === 'registered'
  const live = open || company.state === 'closed'
  const owners = company.ties.filter((tie) => tie.kind === 'owner')
  const people = company.ties.filter((tie) => tie.kind === 'staff')
  const tag = STATE_TAG[company.state]
  const go = async (...args: Parameters<Run>) => setRefused(await run(...args))

  return (
    <li className={`${CARD} az-arrive-row overflow-hidden`}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 bg-azeegle-haze px-4 py-4 sm:px-5">
        <Shopfront awning={company.awning} className="h-auto w-28 shrink-0 sm:w-36" closed={company.state === 'closed' || company.state === 'struck'} sign={company.sign} trade={company.trade} />
        <div className="min-w-0 flex-1 basis-56">
          <p className={`${TAG} ${tag.tone}`}>{tag.label}</p>
          <h3 className="mt-1.5 font-azeegle text-2xl font-medium leading-tight [overflow-wrap:anywhere] focus:outline-none" id={focus} tabIndex={-1}>
            {company.name}
          </h3>
          <p className={`text-[15px] [overflow-wrap:anywhere] ${QUIET}`}>
            {company.motto ? `${company.motto} · ` : ''}
            {TRADES[company.trade]}
            {company.town ? ` · ${company.town}` : ''}
          </p>
        </div>
        {company.state === 'struck' ? null : (
          <div className="flex flex-wrap gap-2">
            {live ? (
              <Link className={CHIP} href={companyHref(company.slug)} prefetch={false}>
                See its page
              </Link>
            ) : null}
            <Link className={`${CHIP} !border-azeegle-sea`} href={`${DESK_PATH}/edit/${company.id}`} prefetch={false}>
              Edit the words
            </Link>
          </div>
        )}
      </div>

      <div className="grid gap-6 px-4 py-5 sm:px-5">
        {company.state === 'asked' ? (
          <p className="leading-relaxed">
            The Government has it and will register it, or say why not. Nobody else sees it until then. You may still change its words.
          </p>
        ) : null}
        {company.state === 'refused' ? (
          <div className="rounded-xl border-2 border-dashed border-[#e3a99c] bg-[#fff8f6] p-4">
            <p className="font-semibold">The Government said no, and why:</p>
            <p className="mt-1.5 whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]">{company.reason ?? 'No reason was written.'}</p>
            <p className={`mt-2 text-[15px] ${QUIET}`}>Change what needs changing, then ask again.</p>
          </div>
        ) : null}
        {company.state === 'struck' ? (
          <div className="rounded-xl border-2 border-dashed border-[#e3a99c] bg-[#fff8f6] p-4">
            <p className="font-semibold">The Government has struck this company from the register. Nobody sees it any more.</p>
            {company.reason ? <p className="mt-1.5 whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]">{company.reason}</p> : null}
          </div>
        ) : null}

        {company.state === 'struck' ? null : (
          <>
            <section aria-label={`Who owns ${company.name}`}>
              <h4 className="font-azeegle text-lg font-medium">Whose it is</h4>
              {owners.length ? (
                <ul className="divide-y divide-dashed divide-[#c5d6e0]">
                  {owners.map((tie) => (
                    <TieRow company={company} key={tie.id} tie={tie} />
                  ))}
                </ul>
              ) : (
                <p className={`mt-1 ${QUIET}`}>Nobody is named as its owner.</p>
              )}
              <h4 className="mt-4 font-azeegle text-lg font-medium">Who works there</h4>
              {people.length ? (
                <ul className="divide-y divide-dashed divide-[#c5d6e0]">
                  {people.map((tie) => (
                    <TieRow company={company} key={tie.id} tie={tie} />
                  ))}
                </ul>
              ) : (
                <p className={`mt-1 ${QUIET}`}>Nobody is named yet.</p>
              )}
              {open ? <NameSomeone company={company} holders={holders} /> : live ? null : <p className={`mt-3 text-[15px] ${QUIET}`}>You can name others once it’s registered: they’re asked first.</p>}
            </section>

            {live ? (
              <section aria-label={`${company.name}’s shops on the map`}>
                <h4 className="font-azeegle text-lg font-medium">Its shops on the map</h4>
                {company.shops.length ? (
                  <ul className="divide-y divide-dashed divide-[#c5d6e0]">
                    {company.shops.map((shop) => (
                      <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5" key={shop.id}>
                        <Link className="min-w-0 flex-1 basis-40 py-1.5 font-semibold text-azeegle-sea underline decoration-azeegle-sky decoration-2 underline-offset-4 [overflow-wrap:anywhere]" href={shop.href} prefetch={false}>
                          {shop.name}
                        </Link>
                        <Sure
                          label="Take its name off"
                          onYes={() => run('unlink', { place: shop.id }, `${shop.name} no longer carries ${company.name}’s name. The place stays on the map.`, focus)}
                          question={`Take ${company.name}’s name off ${shop.name}? The place stays on the map.`}
                          yes="Take it off"
                        />
                      </li>
                    ))}
                  </ul>
                ) : null}
                {open ? (
                  <p className={`mt-1 text-[15px] leading-relaxed ${QUIET}`}>
                    To add one, open a place of yours on{' '}
                    <Link className="font-semibold text-azeegle-sea underline underline-offset-4" href="/maps" prefetch={false}>
                      Azeegle Maps
                    </Link>
                    , edit it, and choose this company. Say there roughly what it sells: anything you like, no prices.
                  </p>
                ) : null}
              </section>
            ) : null}

            <section aria-label={`More to do with ${company.name}`} className="border-t-2 border-azeegle-haze pt-4">
              <Fault refused={refused} />
              <div className="flex flex-wrap items-start gap-2">
                {company.state === 'refused' ? (
                  <button className={PILL} disabled={busy} onClick={() => go('ask', { id: company.id }, `${company.name} is with the Government again.`, focus)} type="button">
                    Ask again
                  </button>
                ) : null}
                {open ? <HandOver company={company} /> : null}
                {company.state === 'closed' ? (
                  <button className={PILL} disabled={busy} onClick={() => go('reopen', { id: company.id }, `${company.name} is open again. Shutters up.`, focus)} type="button">
                    Reopen it
                  </button>
                ) : null}
                {open ? (
                  <Sure
                    label="Close it"
                    onYes={() => run('close', { id: company.id }, `${company.name} is closed. It stays in the register, and you can reopen it.`, focus)}
                    question={`Close ${company.name}? It stays in the register with its shutters down, and you can reopen it.`}
                    yes="Close it"
                  />
                ) : null}
                {company.state === 'asked' || company.state === 'refused' ? (
                  <Sure
                    label="Discard the application"
                    onYes={() => run('discard', { id: company.id }, `${company.name}’s application is thrown away.`, 'kept')}
                    question={`Throw ${company.name}’s application away? This can’t be undone.`}
                    yes="Throw it away"
                  />
                ) : null}
                {staff && live ? (
                  <Sure
                    label="Strike it"
                    onYes={(reason) => run('strike', { id: company.id, reason }, `${company.name} is struck from the register.`, focus)}
                    question={`Strike ${company.name} from the register? Nobody will see it any more.`}
                    yes="Strike it"
                  >
                    Why? Its keeper reads this.
                  </Sure>
                ) : null}
              </div>
            </section>
          </>
        )}
      </div>
    </li>
  )
}

// ── The desk ───────────────────────────────────────────────────────────────

export function Desk({ desk, holders, others, said }: { desk: DeskData; holders: Holder[]; /** For staff: the public companies someone else keeps. */ others: (CompanyMark & { closed: boolean })[]; said?: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(said ?? '')
  const status = useRef<HTMLParagraphElement>(null)
  const focusNext = useRef<string | null>(null)

  // The page has been read again: the focus goes to what the act was about, or to its result.
  useEffect(() => {
    const id = focusNext.current
    if (!id) return
    focusNext.current = null
    ;(document.getElementById(id) ?? status.current)?.focus()
  }, [desk])

  const run = useCallback<Run>(
    async (name, sent, done, focus) => {
      setBusy(true)
      const outcome = await act(name, sent)
      setBusy(false)
      if ('refused' in outcome) return outcome.refused
      setResult(done)
      focusNext.current = focus ?? 'desk-result'
      router.refresh()
      return null
    },
    [router],
  )

  const waits = desk.asked.length + desk.offered.length + desk.waiting.length
  const canFound = desk.names.length > 0 || desk.staff

  return (
    <DeskContext.Provider value={{ run, busy }}>
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 md:py-12">
        <p
          aria-live="polite"
          className={result ? 'mb-8 rounded-xl border-2 border-azeegle-lamp bg-azeegle-glow px-4 py-3 font-semibold focus:outline-none' : 'sr-only'}
          id="desk-result"
          ref={status}
          role="status"
          tabIndex={-1}
        >
          {result}
        </p>

        {canFound ? null : (
          <div className="mb-10 rounded-[1.1rem] border-2 border-azeegle-lamp bg-azeegle-glow p-5">
            <h2 className="font-azeegle text-xl font-medium">Your account has no player on it yet</h2>
            <p className="mt-1.5 leading-relaxed">
              A company belongs to someone on Rulercraft, so founding one needs the player you play as on your account. Say who you are on{' '}
              <Link className="font-medium text-azeegle-deep underline underline-offset-4" href="/account" prefetch={false}>
                your account page
              </Link>, and once an admin has confirmed it, come back and found your company.
            </p>
          </div>
        )}

        <section aria-labelledby="waiting">
          <h2 className={`${H2} focus:outline-none`} id="waiting" tabIndex={-1}>
            Waiting for your word
          </h2>
          {waits ? <Waiting desk={desk} /> : <p className={`mt-2 text-lg ${QUIET}`}>Nothing is waiting for you. We checked the tray twice.</p>}
        </section>

        <section aria-labelledby="kept" className="mt-14">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <h2 className={`${H2} focus:outline-none`} id="kept" tabIndex={-1}>
              Your companies
            </h2>
            {canFound ? (
              <Link className={desk.companies.length ? PILL_SOFT : PILL} href={`${DESK_PATH}/new`} prefetch={false}>
                Found {desk.companies.length ? 'another' : 'a company'}
              </Link>
            ) : null}
          </div>
          {desk.companies.length ? (
            <ul className="mt-5 grid gap-6">
              {desk.companies.map((company) => (
                <Kept company={company} holders={holders} key={company.id} staff={desk.staff} />
              ))}
            </ul>
          ) : (
            <div className="mt-5 rounded-[1.1rem] border-2 border-dashed border-[#c5d6e0] px-5 py-7">
              <p className="font-azeegle text-xl font-medium">You keep no company yet.</p>
              <p className={`mt-1 max-w-xl leading-relaxed ${QUIET}`}>
                Found one and it appears here: first as an application with the Government, then, once registered, on the street for everyone.
              </p>
            </div>
          )}
        </section>

        {desk.named.length ? (
          <section aria-labelledby="named" className="mt-14">
            <h2 className={`${H2} focus:outline-none`} id="named" tabIndex={-1}>
              Where you’re named
            </h2>
            <p className={`mt-1.5 ${QUIET}`}>In companies someone else keeps. You may leave any of them whenever you like.</p>
            <ul className={`mt-4 divide-y divide-dashed divide-[#c5d6e0] ${CARD} px-4`}>
              {desk.named.map((line) => (
                <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3" key={line.tie}>
                  <Mini company={line.company} />
                  <p className="min-w-0 flex-1 basis-56 [overflow-wrap:anywhere]">
                    <strong>{line.as}</strong> is {termsOf(line)} of{' '}
                    <Link className="font-semibold text-azeegle-sea underline decoration-azeegle-sky decoration-2 underline-offset-4" href={companyHref(line.company.slug)} prefetch={false}>
                      {line.company.name}
                    </Link>
                    .
                  </p>
                  <Sure
                    label="Leave"
                    onYes={() => run('drop', { tie: line.tie }, `${line.as} has left ${line.company.name}.`, 'named')}
                    question={`Take ${line.as} off ${line.company.name}’s page? To come back, its keeper has to name you again.`}
                    yes="Leave"
                  />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {desk.staff && others.length ? (
          <section aria-labelledby="drawer" className="mt-14">
            <h2 className={`${H2} focus:outline-none`} id="drawer" tabIndex={-1}>
              The Government’s drawer
            </h2>
            <p className={`mt-1.5 ${QUIET}`}>Every other company in the register. Striking one takes it out of everyone’s sight, with a reason for its keeper.</p>
            <ul className={`mt-4 divide-y divide-dashed divide-[#c5d6e0] ${CARD} px-4`}>
              {others.map((company) => (
                <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3" key={company.id}>
                  <Mini closed={company.closed} company={company} />
                  <p className="min-w-0 flex-1 basis-48 [overflow-wrap:anywhere]">
                    <Link className="font-semibold text-azeegle-sea underline decoration-azeegle-sky decoration-2 underline-offset-4" href={companyHref(company.slug)} prefetch={false}>
                      {company.name}
                    </Link>
                    {company.closed ? <span className={QUIET}> · closed</span> : null}
                  </p>
                  <Link className={CHIP} href={`${DESK_PATH}/edit/${company.id}`} prefetch={false}>
                    Edit
                  </Link>
                  <Sure
                    label="Strike"
                    onYes={(reason) => run('strike', { id: company.id, reason }, `${company.name} is struck from the register.`, 'drawer')}
                    question={`Strike ${company.name} from the register? Nobody will see it any more.`}
                    yes="Strike it"
                  >
                    Why? Its keeper reads this.
                  </Sure>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </DeskContext.Provider>
  )
}
