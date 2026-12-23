import { isBedrockName } from '@/maps/players'
import { minecraftHeadUrl } from '@/components/site/format'

/**
 * A player by name, with their head as elsewhere on the site: from the skin
 * service for a Java name, an initial for a Bedrock one (it starts with a
 * dot and the service has no head for it). 24px, so the head's 8×8 pixels
 * land on whole ones.
 */
export function Head({ name, size = 24 }: { name: string; size?: 24 | 32 }) {
  const box = { width: size, height: size }
  return isBedrockName(name) ? (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-[5px] bg-azeegle-sky font-azeegle text-[13px] font-semibold text-azeegle-deep"
      style={box}
    >
      {(name.replace(/^\./, '').charAt(0) || '·').toUpperCase()}
    </span>
  ) : (
    // eslint-disable-next-line @next/next/no-img-element -- the skin service's own picture, straight to the browser: no function resizes it
    <img
      alt=""
      className="shrink-0 rounded-[5px] bg-azeegle-sky [image-rendering:pixelated]"
      decoding="async"
      height={size}
      loading="lazy"
      src={minecraftHeadUrl(name)}
      style={box}
      width={size}
    />
  )
}
