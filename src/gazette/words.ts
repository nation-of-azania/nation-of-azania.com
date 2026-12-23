/** The Gazette's figures in words, and what its links say of a decree. Pure. */

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']

/** "five", up to twelve; "13" from there on. */
export const inWords = (count: number): string => WORDS[count] ?? count.toLocaleString('en-GB')

/** "one schedule", "two schedules", "13 schedules". */
export const counted = (count: number, one: string, many = `${one}s`): string => `${inWords(count)} ${count === 1 ? one : many}`

/** "50 people", "1 person". */
export const people = (count: number): string => `${count.toLocaleString('en-GB')} ${count === 1 ? 'person' : 'people'}`

/** "a, b and c". */
export const listed = (items: string[]): string =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`

/** A sanction list's name where Azania is speaking of its own: "Severe Sanction List" for "Severe Sanction List of Azania". */
export const shortListName = (name: string): string => name.replace(/ of Azania$/i, '') || name
