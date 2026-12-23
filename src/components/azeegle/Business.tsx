import Link from 'next/link'

import { BUSINESS_PATH } from '@/business/rules'
import { Shopfront } from '@/components/business/Shopfront'

import { AzeegleWordmark } from './Wordmark'

/**
 * Azeegle Business on the front page: the register of the players'
 * companies, as a street of three shopfronts. The shops here are nobody's,
 * drawn from the same parts as the real ones, so the page reads nothing
 * for them and is as static as before.
 */
const STREET = [
  { awning: 'coral', sign: 'cup', trade: 'leisure' },
  { awning: 'lamp', sign: 'bread', trade: 'goods' },
  { awning: 'leaf', sign: 'flower', trade: 'magic' },
] as const

export function Business() {
  return (
    <section aria-labelledby="business" className="bg-azeegle-glow">
      <div className="mx-auto grid max-w-6xl gap-x-16 gap-y-12 px-6 py-20 md:py-28 lg:grid-cols-2 lg:items-center">
        <div aria-hidden="true" className="relative mx-auto w-full max-w-[34rem] lg:order-none">
          <div className="grid grid-cols-3 items-end gap-0">
            {STREET.map((shop, i) => (
              <Shopfront awning={shop.awning} className={`block h-auto w-full ${i === 1 ? '' : 'max-md:hidden'}`} key={shop.sign} sign={shop.sign} trade={shop.trade} />
            ))}
          </div>
          <div className="-mt-[3px] h-[3px] rounded-full bg-azeegle-ink" />
        </div>
        <div className="max-w-xl lg:order-first">
          <AzeegleWordmark className="h-8 w-auto text-azeegle-sea" product="Business" productClassName="text-azeegle-ink" />
          <h2 className="mt-7 text-balance font-azeegle text-[2.5rem] font-medium leading-[1.05] tracking-[-0.01em] md:text-5xl" id="business">
            You open the shop. We keep the paperwork.
          </h2>
          <p className="mt-5 text-lg leading-relaxed">
            Every company on Rulercraft that asked to be written down: what it trades, whose it is, and where its chest shops stand on the map. Players found them, the Government registers
            them, and nothing is for sale but in the game.
          </p>
          <Link
            className="mt-8 inline-flex h-12 items-center rounded-full bg-azeegle-sea px-6 font-azeegle text-lg font-medium text-white transition-colors hover:bg-azeegle-deep focus-visible:outline-azeegle-ink"
            href={BUSINESS_PATH}
            prefetch={false}
          >
            Walk down the street
          </Link>
        </div>
      </div>
    </section>
  )
}
