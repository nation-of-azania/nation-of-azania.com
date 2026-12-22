import type { ComponentProps, CSSProperties } from 'react'

/**
 * The small phone beside the name of someone who plays on Bedrock (a phone,
 * a tablet, a console), wherever a player's name is shown on its own: on
 * Azania Maps (src/components/maps/ui/PlayerName.tsx, and the name tags on
 * the map), on the sanction lists (src/blocks/components/Sanctions/Player.tsx),
 * under a map in an article, on a town's link-preview card, in the
 * Publishing Desk's list of users and on the account page.
 * Both kinds are Minecraft players, so it's a mark after the name rather
 * than a word; the name keeps its dot, which is part of what's typed in a
 * command.
 *
 * Drawn on the grid and in the stroke of the map's icons
 * (src/components/maps/ui/icons.tsx), cropped to the phone, and sized by
 * the text it follows: it stands on the line as a capital letter would, in
 * the text's colour, quieter. Everything is set in line, since the desk
 * doesn't load the site's Tailwind.
 */

/** What the mark means, as its hint. */
export const BEDROCK_WORDS = 'Plays on Bedrock (phone, tablet or console)'

export const PHONE_BOX = '5 1 14 22'
export const PHONE = 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM10.5 18h3'

/** The same drawing as markup, for the map's name tags, which are built by hand (maps/layers/PlayersLayer.tsx; maps.css sizes it). */
export const BEDROCK_SVG = `<svg aria-hidden='true' viewBox='${PHONE_BOX}'><path d='${PHONE}'/></svg>`

const MARK: CSSProperties = {
  display: 'inline-block',
  flex: 'none',
  width: '0.55em',
  height: '0.86em',
  marginInlineStart: '0.4em',
  position: 'relative',
  top: '0.09em',
  opacity: 0.7,
}

/**
 * The mark, set straight after the name. A screen reader hears "Bedrock
 * player" after it, once: the longer words are the hint's alone. `said`
 * keeps it quiet where the words beside it already say so.
 */
export function BedrockMark({ said = false, title = BEDROCK_WORDS, style, ...props }: ComponentProps<'span'> & { said?: boolean }) {
  return (
    <span style={{ ...MARK, ...style }} title={title || undefined} {...props}>
      <svg
        {...(said ? { 'aria-hidden': true } : { 'aria-label': 'Bedrock player', role: 'img' })}
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }}
        viewBox={PHONE_BOX}
      >
        <path d={PHONE} />
      </svg>
    </span>
  )
}
