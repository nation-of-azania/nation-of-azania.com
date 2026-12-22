/**
 * The light on Founders' Point, along the foot of an error page: it goes
 * out for a moment, once, and comes back on, which is what nearly always
 * happens. For a reader who asks for less motion it is simply lit.
 *
 * Drawn for pages that have no stylesheet of the site's to call on
 * (src/app/global-error.tsx), so its colours are literal: the harbour's of
 * globals.css. Nothing in it scales. The sea runs as wide as the page and
 * the lighthouse stands in the middle of it, the same size on a phone.
 * Decorative.
 */

const HEIGHT = 224

const MOTION =
  '@media (prefers-reduced-motion:no-preference){.hl-lit{animation:hl-out 3.6s .5s ease-in-out backwards}}' +
  '@keyframes hl-out{0%,60%{opacity:0}4%{opacity:.8}8%{opacity:.3}12%{opacity:1}22%{opacity:0}72%{opacity:.55}80%{opacity:.15}100%{opacity:1}}'

export function HarbourLight({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} height={HEIGHT} width="100%" xmlns="http://www.w3.org/2000/svg">
      <style dangerouslySetInnerHTML={{ __html: MOTION }} />
      <defs>
        <linearGradient gradientUnits="userSpaceOnUse" id="hl-ray" x1="0" x2="760">
          <stop stopColor="#f2d59a" />
          <stop offset="1" stopColor="#f2d59a" stopOpacity="0" />
        </linearGradient>
        <pattern height={HEIGHT} id="hl-far" patternUnits="userSpaceOnUse" width="56">
          <path d="M0 166q14 -10 28 0t28 0V224H0Z" fill="#c3d3df" />
          <path d="M0 184q14 10 28 0t28 0V224H0Z" fill="#2c6b93" />
        </pattern>
        <pattern height={HEIGHT} id="hl-near" patternUnits="userSpaceOnUse" width="56">
          <path d="M0 202q14 -10 28 0t28 0V224H0Z" fill="#0f2638" />
        </pattern>
      </defs>
      {/* Its origin is the lamp. */}
      <svg overflow="visible" x="50%" y="62">
        <g className="hl-lit" fill="url(#hl-ray)">
          <path d="M0 -5L760 -56V44L0 5Z" />
          <path d="M0 -5L760 -56V44L0 5Z" transform="scale(-1 1)" />
        </g>
      </svg>
      <rect fill="url(#hl-far)" height={HEIGHT} width="100%" />
      <svg overflow="visible" x="50%" y="62">
        <path d="M-58 150L-40 124Q-36 118 -28 118H26Q34 118 38 124L60 150Z" fill="#0a1b2a" />
        <path d="M-11 18H11L18 118H-18Z" fill="#fbf8f1" />
        <path d="M-12.8 44H12.8L14.7 71H-14.7Z M-16.4 95H16.4L18 118H-18Z" fill="#bb4631" />
        <path d="M-11 18H11L18 118H-18Z" fill="none" stroke="#0a1b2a" strokeLinejoin="round" strokeWidth="2.5" />
        <path d="M-16 12H16V18H-16Z M-12 -10L0 -24L12 -10Z M-1.2 -31H1.2V-22H-1.2Z" fill="#0a1b2a" />
        <path d="M-8.5 -10H8.5V12H-8.5Z" fill="#14334b" />
        <path className="hl-lit" d="M-6 -8H6V10H-6Z" fill="#f0b03f" />
        <path d="M-4 118V108a4 4 0 0 1 8 0V118Z" fill="#0a1b2a" />
      </svg>
      <rect fill="url(#hl-near)" height={HEIGHT} width="100%" />
    </svg>
  )
}
