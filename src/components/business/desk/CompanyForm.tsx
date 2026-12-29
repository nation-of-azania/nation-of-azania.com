'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'

import {
  ABOUT_MAX,
  AWNINGS,
  DESK_PATH,
  MOTTO_MAX,
  NAME_MAX,
  readWords,
  SIGNS,
  TRADES,
  type Awning,
  type CompanyWords,
  type Sign,
  type Trade,
} from '@/business/rules'

import { CompanyCard } from '../CompanyCard'
import { AWNING_COLOUR } from '../look'
import { Shopfront, SignMark } from '../Shopfront'
import { INPUT, LABEL, PILL, PILL_SOFT, QUIET } from '../ui'
import { act } from './act'

/**
 * Founding a company, or changing its words: the form, and beside it the
 * shopfront as it will stand on the street, built as one types. On a phone
 * the shop stays at the top of the window while the form scrolls under it,
 * so every choice shows at once.
 *
 * What's wrong is said at its own field (the server names it: `field`),
 * which takes the focus. The same rules run here first (readWords), so most
 * mistakes never cost a request.
 */

type Field = keyof CompanyWords
type Props = {
  /** The company being changed; none when founding. */
  company?: { id: number; /** In its first day. */ fresh: boolean } & CompanyWords
  /** Whether the name can still be changed: on its first day, afterwards by an admin alone. */
  mayRename: boolean
  /** Whose it is, as the card will say: the founder to be, or its owners now. */
  owners: { name: string; player: boolean }[]
  /** Town names to suggest. Any town on the Rulercraft map may be typed. */
  towns: string[]
}

export function CompanyForm({ company, mayRename, owners, towns }: Props) {
  const router = useRouter()
  const [name, setName] = useState(company?.name ?? '')
  const [motto, setMotto] = useState(company?.motto ?? '')
  const [about, setAbout] = useState(company?.about ?? '')
  const [trade, setTrade] = useState<Trade | ''>(company?.trade ?? '')
  const [awning, setAwning] = useState<Awning>(company?.awning ?? 'lamp')
  const [sign, setSign] = useState<Sign>(company?.sign ?? 'sun')
  const [town, setTown] = useState(company?.town ?? '')
  const [fault, setFault] = useState<{ field: Field | null; message: string } | null>(null)
  const [busy, setBusy] = useState(false)
  // What changed last, so the shop can show it: a new awning unrolls, a new sign drops in.
  const [fresh, setFresh] = useState<{ what: 'awning' | 'sign'; n: number } | null>(null)
  const form = useRef<HTMLFormElement>(null)

  const describe = (field: Field) => (fault?.field === field ? { 'aria-invalid': true, 'aria-describedby': `f-${field}-e` } : {})
  const wrong = (field: Field) =>
    fault?.field === field ? (
      <p className="mt-1.5 text-[15px] font-semibold text-[#a3321c]" id={`f-${field}-e`}>
        {fault.message}
      </p>
    ) : null

  const fail = (field: string | undefined, message: string) => {
    const known = (['name', 'motto', 'about', 'trade', 'awning', 'sign', 'town'] as const).find((key) => key === field) ?? null
    setFault({ field: known, message })
    requestAnimationFrame(() => {
      const target = known ? form.current?.querySelector<HTMLElement>(`[data-field="${known}"]`) : document.getElementById('f-e')
      target?.focus()
    })
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const sent = { name, motto, about, trade, awning, sign, town }
    const read = readWords(sent)
    if ('field' in read) return fail(read.field, read.message)
    setFault(null)
    setBusy(true)
    const outcome = await act(company ? 'edit' : 'found', company ? { id: company.id, ...sent } : sent)
    if ('refused' in outcome) {
      setBusy(false)
      return fail(outcome.refused.field, outcome.refused.message)
    }
    const id = outcome.answer.company?.id
    router.push(`${DESK_PATH}?said=${company ? 'changed' : `founded${id ? `&co=${id}` : ''}`}${id ? `#co-${id}` : ''}`)
    router.refresh()
  }

  const shown = name.trim() || 'Your company’s name'
  const preview = {
    name: shown,
    slug: null,
    awning,
    sign,
    trade: trade || ('goods' as Trade),
    motto: motto.trim() || null,
    state: 'registered' as const,
    town: town.trim().replace(/_/g, ' ') || null,
    owners,
    shops: 0,
  }
  const freshClass = fresh ? (fresh.what === 'awning' ? 'az-fresh' : 'az-fresh-sign') : ''

  return (
    <div className="mx-auto grid max-w-6xl gap-x-12 px-4 pb-14 sm:px-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:pt-10">
      {/* The shop, as it will be. On a phone: a strip that stays in view. Wide: the whole card, beside the form. */}
      <div className="sticky top-0 z-10 -mx-4 border-b-2 border-azeegle-sky bg-white/95 px-4 py-2.5 backdrop-blur-sm sm:-mx-6 sm:px-6 lg:hidden" data-preview="strip">
        <div className="flex items-center gap-3.5">
          <div className={`w-[7.5rem] shrink-0 rounded-xl bg-azeegle-haze px-2 pt-1 ${freshClass}`} key={fresh?.n ?? 0}>
            <Shopfront awning={awning} className="block h-auto w-full" sign={sign} trade={preview.trade} />
          </div>
          <div aria-hidden="true" className="min-w-0">
            <p className={`text-[13px] font-semibold ${QUIET}`}>On the street it’ll be</p>
            <p className={`truncate font-azeegle text-xl font-medium leading-tight ${name.trim() ? '' : 'text-[#6b7f8e]'}`}>{shown}</p>
            <p className="truncate text-[15px]">{preview.motto ?? (trade ? TRADES[trade] : ' ')}</p>
          </div>
        </div>
      </div>
      <aside aria-label="How it will look on the street" className="order-last hidden lg:block">
        <div className="sticky top-6">
          <p className={`mb-2.5 font-azeegle text-lg font-medium ${QUIET}`}>How it will look on the street</p>
          <div className={freshClass} key={fresh?.n ?? 0}>
            <CompanyCard className={name.trim() ? '' : '[&_p:first-of-type]:text-[#6b7f8e]'} company={preview} heading="p" />
          </div>
          <p className={`mt-3 text-[15px] leading-relaxed ${QUIET}`}>The building goes by the trade. The awning and the window are yours.</p>
        </div>
      </aside>

      <form className="min-w-0 pt-7 lg:pt-0" noValidate onSubmit={submit} ref={form}>
        {fault && !fault.field ? (
          <p className="mb-6 rounded-xl border-2 border-dashed border-[#e3a99c] bg-[#fff8f6] px-4 py-3 font-semibold text-[#a3321c] focus:outline-none" id="f-e" role="alert" tabIndex={-1}>
            {fault.message}
          </p>
        ) : null}

        <div className="grid gap-7">
          <div>
            <label className={LABEL} htmlFor="f-name">
              What is it called?
            </label>
            {mayRename ? (
              <>
                <input
                  autoComplete="off"
                  className={`${INPUT} mt-2 text-lg`}
                  data-field="name"
                  id="f-name"
                  maxLength={NAME_MAX}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Second Sun Press"
                  value={name}
                  {...describe('name')}
                />
                {wrong('name')}
                {company && !company.fresh ? null : (
                  <p className={`mt-1.5 text-[15px] ${QUIET}`} id="f-name-h">
                    {company ? 'You can change it during its first day. After that the name is fixed.' : 'Choose well: you can change it during its first day, and after that it’s fixed.'}
                  </p>
                )}
              </>
            ) : (
              <>
                <input aria-describedby="f-name-h" className={`${INPUT} mt-2 bg-azeegle-haze text-lg`} data-field="name" id="f-name" readOnly value={name} />
                <p className={`mt-1.5 text-[15px] ${QUIET}`} id="f-name-h">
                  After its first day a company keeps its name. Ask the Government if it has to change.
                </p>
                {wrong('name')}
              </>
            )}
          </div>

          <div>
            <label className={LABEL} htmlFor="f-motto">
              Its motto <span className={`font-body text-[15px] font-normal ${QUIET}`}>(if it has one)</span>
            </label>
            <input
              className={`${INPUT} mt-2`}
              data-field="motto"
              id="f-motto"
              maxLength={MOTTO_MAX}
              onChange={(event) => setMotto(event.target.value)}
              placeholder="Bread by sunrise."
              value={motto}
              {...describe('motto')}
            />
            {wrong('motto')}
          </div>

          <fieldset>
            <legend className={LABEL}>The awning</legend>
            <div className="mt-2.5 flex flex-wrap gap-2.5" data-field="awning" tabIndex={-1}>
              {(Object.keys(AWNINGS) as Awning[]).map((key) => (
                <label
                  className="relative flex h-14 w-14 cursor-pointer overflow-hidden rounded-2xl border-2 border-azeegle-ink/25 has-checked:border-azeegle-ink has-checked:ring-4 has-checked:ring-azeegle-lamp has-focus-visible:outline-3 has-focus-visible:outline-offset-4 has-focus-visible:outline-azeegle-ink"
                  key={key}
                  title={AWNINGS[key]}
                >
                  <input
                    checked={awning === key}
                    className="sr-only"
                    name="awning"
                    onChange={() => {
                      setAwning(key)
                      setFresh((last) => ({ what: 'awning', n: (last?.n ?? 0) + 1 }))
                    }}
                    type="radio"
                    value={key}
                  />
                  <span className="sr-only">{AWNINGS[key]}</span>
                  <span
                    aria-hidden="true"
                    className="block h-full w-full"
                    style={{ background: `repeating-linear-gradient(90deg, ${AWNING_COLOUR[key].stripe} 0 12.5px, #fff 12.5px 25px)` }}
                  />
                </label>
              ))}
            </div>
            <p aria-hidden="true" className={`mt-2 text-[15px] ${QUIET}`}>
              {AWNINGS[awning]}
            </p>
            {wrong('awning')}
          </fieldset>

          <fieldset>
            <legend className={LABEL}>In the window</legend>
            <div className="mt-2.5 grid grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-2" data-field="sign" tabIndex={-1}>
              {(Object.keys(SIGNS) as Sign[]).map((key) => (
                <label
                  className="flex aspect-square cursor-pointer items-center justify-center rounded-2xl border-2 border-azeegle-sky bg-white text-azeegle-ink transition-colors hover:border-azeegle-shoal has-checked:border-azeegle-ink has-checked:bg-azeegle-glow has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-azeegle-ink"
                  key={key}
                  title={SIGNS[key]}
                >
                  <input
                    checked={sign === key}
                    className="sr-only"
                    name="sign"
                    onChange={() => {
                      setSign(key)
                      setFresh((last) => ({ what: 'sign', n: (last?.n ?? 0) + 1 }))
                    }}
                    type="radio"
                    value={key}
                  />
                  <span className="sr-only">{SIGNS[key]}</span>
                  <SignMark className="h-8 w-8" sign={key} />
                </label>
              ))}
            </div>
            <p aria-hidden="true" className={`mt-2 text-[15px] ${QUIET}`}>
              {SIGNS[sign]}
            </p>
            {wrong('sign')}
          </fieldset>

          <div>
            <label className={LABEL} htmlFor="f-trade">
              What does it do?
            </label>
            <select className={`${INPUT} mt-2`} data-field="trade" id="f-trade" onChange={(event) => setTrade(event.target.value as Trade | '')} value={trade} {...describe('trade')}>
              <option value="">Choose its trade</option>
              {(Object.keys(TRADES) as Trade[]).map((key) => (
                <option key={key} value={key}>
                  {TRADES[key]}
                </option>
              ))}
            </select>
            {wrong('trade')}
          </div>

          <div>
            <label className={LABEL} htmlFor="f-town">
              Where is it at home? <span className={`font-body text-[15px] font-normal ${QUIET}`}>(if anywhere)</span>
            </label>
            <input
              autoComplete="off"
              className={`${INPUT} mt-2`}
              data-field="town"
              id="f-town"
              list={towns.length ? 'f-towns' : undefined}
              maxLength={40}
              onChange={(event) => setTown(event.target.value)}
              placeholder="A town’s name"
              value={town}
              {...describe('town')}
            />
            {towns.length ? (
              <datalist id="f-towns">
                {towns.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            ) : null}
            {wrong('town')}
            <p className={`mt-1.5 text-[15px] ${QUIET}`}>Any town on the Rulercraft map, in any nation, as it’s spelt there. Leave it empty for a company of no fixed home.</p>
          </div>

          <div>
            <label className={LABEL} htmlFor="f-about">
              In its own words <span className={`font-body text-[15px] font-normal ${QUIET}`}>(if you like)</span>
            </label>
            <textarea
              className={`${INPUT} mt-2 min-h-36 leading-relaxed`}
              data-field="about"
              id="f-about"
              maxLength={ABOUT_MAX}
              onChange={(event) => setAbout(event.target.value)}
              placeholder="What it makes, who it’s for, how it began."
              value={about}
              {...describe('about')}
            />
            {wrong('about')}
            <p className={`mt-1 text-right text-[15px] tabular-nums ${QUIET}`}>
              {about.length} of {ABOUT_MAX}
            </p>
          </div>
        </div>

        {company ? null : (
          <div className="mt-9 max-w-xl rounded-xl border-2 border-azeegle-lamp bg-azeegle-glow px-4 py-3.5 leading-relaxed" id="f-terms">
            <p className="font-semibold">It’s public the moment you press the button.</p>
            <p className="mt-1 text-[15px]">
              Nobody reads it first: it goes straight into the register and onto the street{owners.length ? ', with you named as its founder and owner' : ''}. For a day you can still change
              its name or take it out again. After that the name is fixed, and a company can be closed but not removed.
            </p>
          </div>
        )}
        <div className={`${company ? 'mt-8' : 'mt-5'} flex flex-wrap items-center gap-3`}>
          <button aria-describedby={company ? undefined : 'f-terms'} className={PILL} disabled={busy} type="submit">
            {company ? 'Save the words' : 'Register it now'}
          </button>
          <Link className={PILL_SOFT} href={DESK_PATH} prefetch={false}>
            Cancel
          </Link>
        </div>
      </form>
    </div>
  )
}
