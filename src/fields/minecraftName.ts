import type { TextField } from 'payload'

/** Java Edition usernames: 3–16 letters, digits or underscores. A leading "." marks a Bedrock player. */
export const MINECRAFT_NAME = /^\.?\w{3,16}$/

/** A Java player's name: the same, without the dot. */
export const JAVA_NAME = /^\w{3,16}$/

/** A Bedrock player's name as Rulercraft writes it, in game, on the map and in Towny: always with the dot. */
export const BEDROCK_NAME = /^\.\w{3,16}$/

/**
 * A Bedrock name as it's kept: trimmed, and with its dot, added when it was
 * left out, since the town lists it's looked up in always have it. Null for
 * none.
 */
export function bedrockNameOf(value: string): string | null {
  const name = value.trim()
  if (!name) return null
  return name.startsWith('.') ? name : `.${name}`
}

/**
 * The name someone plays under on Java Edition, kept as `minecraftName`.
 * Optional; when set, the player's head is used as the avatar on bylines
 * (see `minecraftHeadUrl` in src/components/site/format.ts). A Bedrock name
 * isn't one: `dotted` says where it belongs instead.
 */
export const minecraftNameField = (description: string, dotted: string, width?: string): TextField => ({
  name: 'minecraftName',
  type: 'text',
  label: 'Java name',
  admin: { description, width },
  validate: (value: null | string | undefined) =>
    !value ||
    JAVA_NAME.test(value.trim()) ||
    (value.trim().startsWith('.') ? dotted : 'Enter the Java name: 3–16 letters, digits or underscores.'),
  hooks: {
    beforeValidate: [
      ({ value }) => (typeof value === 'string' ? value.trim() || undefined : value),
    ],
  },
})

/**
 * The name someone plays under on Bedrock (a phone, a tablet, a console),
 * beside their Java one: to Rulercraft they are two players, each with its
 * own town. No head comes with it: the skin service knows Java players only.
 */
export const bedrockNameField = (description: string, width?: string): TextField => ({
  name: 'bedrockName',
  type: 'text',
  label: 'Bedrock name',
  admin: { description, placeholder: '.Name', width },
  validate: (value: null | string | undefined) =>
    !value ||
    BEDROCK_NAME.test(value) ||
    'Enter the Bedrock name as the Rulercraft map shows it: a dot, then 3–16 letters, digits or underscores.',
  hooks: {
    beforeValidate: [({ value }) => (typeof value === 'string' ? bedrockNameOf(value) : value)],
  },
})
