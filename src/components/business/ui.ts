/** Azeegle Business's own few shapes, said once: the pages and the desk share them. */

export const PILL =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-azeegle-sea bg-azeegle-sea px-5 py-1.5 text-center font-azeegle text-[1.0625rem] font-medium text-white transition-colors hover:border-azeegle-deep hover:bg-azeegle-deep disabled:cursor-not-allowed disabled:opacity-60'
export const PILL_SOFT =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-azeegle-sea bg-white px-5 py-1.5 text-center font-azeegle text-[1.0625rem] font-medium text-azeegle-sea transition-colors hover:bg-azeegle-haze hover:text-azeegle-deep disabled:cursor-not-allowed disabled:opacity-60'
/** A smaller press, still 44px tall. */
export const CHIP =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border-2 border-azeegle-sky bg-white px-4 py-1 text-[15px] font-semibold text-azeegle-sea transition-colors hover:border-azeegle-shoal hover:text-azeegle-deep disabled:cursor-not-allowed disabled:opacity-60'
export const CHIP_WARN =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border-2 border-[#f1c7bd] bg-white px-4 py-1 text-[15px] font-semibold text-[#a3321c] transition-colors hover:border-[#a3321c] disabled:cursor-not-allowed disabled:opacity-60'
/** The street: as many shopfronts across as fit. */
export const STREET = 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,15.5rem),1fr))] gap-4 md:gap-5'
export const CARD = 'rounded-[1.1rem] border-2 border-azeegle-sky bg-white'
export const H2 = 'font-azeegle text-[1.75rem] font-medium leading-tight tracking-[-0.01em] text-azeegle-ink md:text-[2rem]'
export const TAG = 'inline-block whitespace-nowrap rounded-full bg-azeegle-glow px-2.5 py-0.5 text-[13px] font-bold text-azeegle-ink'
export const QUIET = 'text-[#4a5f70]'
export const INPUT =
  'block min-h-12 w-full rounded-xl border-2 border-[#9fbdd0] bg-white px-3.5 py-2 text-base text-azeegle-ink placeholder:text-[#6b7f8e] focus:border-azeegle-sea aria-[invalid=true]:border-[#a3321c]'
export const LABEL = 'block font-azeegle text-[1.0625rem] font-medium text-azeegle-ink'

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
/** 20 November 2026. */
export const day = (iso: string | null | undefined): string | null => {
  const at = iso ? new Date(iso) : null
  return at && !Number.isNaN(at.getTime()) ? DAY.format(at) : null
}

/** "one shop", "3 shops". */
export const many = (n: number, one: string, more = `${one}s`): string => `${n === 1 ? 'one' : n.toLocaleString('en-GB')} ${n === 1 ? one : more}`
