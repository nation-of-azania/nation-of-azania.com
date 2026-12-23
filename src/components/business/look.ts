import type { Awning, Sign, Trade } from '@/business/rules'

/**
 * How a company looks (./Shopfront.tsx): the awning's colours, what stands
 * in the window, and the building, which goes by the trade. Plain data, so
 * the pages, the map's panel and the desk's live preview draw the same shop.
 */

/** The ink every shop is drawn in (globals.css → --color-azeegle-ink). */
export const INK = '#0b2a40'

/** Each awning's stripe; `pale` ones are light enough that the door takes the lamp's glow. */
export const AWNING_COLOUR: Record<Awning, { stripe: string; pale?: boolean }> = {
  sea: { stripe: '#0f5f93' },
  lamp: { stripe: '#f6a81f', pale: true },
  sky: { stripe: '#7cc0e6', pale: true },
  deep: { stripe: '#0b3a5b' },
  coral: { stripe: '#e8674f' },
  blossom: { stripe: '#f3a3c0', pale: true },
  leaf: { stripe: '#4c9a5a' },
  clay: { stripe: '#b8683a' },
  plum: { stripe: '#7b3f79' },
}

/** The building over the awning: a flat front with a cornice, a gable, or a rounded false front. */
export type Roof = 'flat' | 'gable' | 'round'
export const ROOF: Record<Trade, Roof> = {
  food: 'gable',
  farming: 'gable',
  mining: 'round',
  timber: 'gable',
  building: 'flat',
  tools: 'flat',
  magic: 'round',
  goods: 'flat',
  fashion: 'round',
  transport: 'round',
  press: 'flat',
  leisure: 'gable',
  services: 'flat',
  holding: 'flat',
  other: 'gable',
}

/** What stands in the window, as strokes around 0,0 in a box 32 across. */
export const SIGN_PATH: Record<Sign, string> = {
  sun: 'M6 0A6 6 0 1 1-6 0A6 6 0 1 1 6 0ZM0-10V-14M0 10V14M-10 0H-14M10 0H14M-7-7L-10-10M7-7L10-10M-7 7L-10 10M7 7L10 10',
  bread: 'M-15 9H15V-1A9 9 0 0 0 6-10H-6A9 9 0 0 0-15-1ZM-6-9V-2M0-10V-2M6-9V-2',
  cup: 'M-11-5H7V5A6 6 0 0 1 1 11H-5A6 6 0 0 1-11 5ZM7-2H10A3.5 3.5 0 0 1 10 5H7M-5-9V-13M0-9V-13',
  wheat: 'M0 14V-13M0-5Q-8-6-8-13Q0-12 0-5Q8-6 8-13Q0-12 0-5M0 4Q-8 3-8-4Q0-3 0 4Q8 3 8-4Q0-3 0 4',
  fish: 'M-14 0Q-4-10 7 0Q-4 10-14 0ZM7 0L14-7V7ZM-8-1V-1.1',
  egg: 'M0-13C6-13 10-3 10 3A10 10 0 0 1-10 3C-10-3-6-13 0-13Z',
  pickaxe: 'M-14-3Q0-15 14-3M0-9V14',
  gem: 'M-8-10H8L14-2L0 13L-14-2ZM-14-2H14M-4-10L-6-2L0 13L6-2L4-10',
  axe: 'M-9 14L4-11M1-6L5-13C11-14 15-9 14-2C9-1 6-3 1-6Z',
  log: 'M-9-6H8M-9 6H8M-9-6A3.5 6 0 0 0-9 6M8-6A4 6 0 0 1 8 6A4 6 0 0 1 8-6ZM8-1.5A1.5 2 0 0 1 8 2',
  brick: 'M-14-9H14V9H-14ZM-14 0H14M0-9V0M-7 0V9M7 0V9',
  hammer: 'M-11-12H9V-4H-11ZM-1-4V14',
  sword: 'M12-13L-3 2M-8-2L2 8M-4 4L-11 11',
  shield: 'M-11-11H11V1C11 8 5 12 0 14C-5 12-11 8-11 1ZM0-11V14',
  bottle: 'M-4-14H4V-7Q10-3 10 4V13H-10V4Q-10-3-4-7ZM-10 5H10',
  book: 'M-13-9H-3Q0-9 0-6V12Q0 9-3 9H-13ZM13-9H3Q0-9 0-6V12Q0 9 3 9H13Z',
  lantern: 'M-8-6H8L10 12H-10ZM-5-6A5 5 0 0 1 5-6M0-11V-15M0 1V7',
  flower: 'M-7-12Q-7-1 0-1Q7-1 7-12L3.5-7L0-13L-3.5-7ZM0-1V14M0 10Q-8 9-9 3M0 10Q8 9 9 3',
  thread: 'M-10-11H4M-10 11H4M-8-11V11M2-11V11M-8-4H2M-8 3H2M11-6V13M11-13A2 3.5 0 0 1 11-6A2 3.5 0 0 1 11-13',
  cart: 'M-14-7H14L11 5H-11ZM-3 9A3 3 0 1 1-9 9A3 3 0 1 1-3 9M9 9A3 3 0 1 1 3 9A3 3 0 1 1 9 9M-15 13.5H15',
  chest: 'M-13-9H13V11H-13ZM-13-1H-2.5M2.5-1H13M-2.5-4H2.5V3H-2.5Z',
  key: 'M-1.5 0A5.5 5.5 0 1 1-12.5 0A5.5 5.5 0 1 1-1.5 0ZM-1.5 0H13M8 0V5M12.5 0V4',
}
