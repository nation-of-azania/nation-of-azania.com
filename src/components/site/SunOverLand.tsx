/**
 * The sun over Azania's highland, along the foot of an error page: a cloud
 * stands before it, once, and moves on, which is what nearly always
 * happens. For a reader who asks for less motion it has already passed.
 *
 * Drawn for pages that have no stylesheet of the site's to call on
 * (src/app/global-error.tsx), so its colours are literal: those of
 * globals.css. Nothing in it scales. Everything is drawn from the middle
 * of the page outwards, the same size on a phone, where the sun, the river
 * and the two homes on its bank are what is left; the mountains and the
 * grass repeat as wide as a screen gets. Decorative.
 */

const HEIGHT = 224

/** The grassland, 1200 wide: once in its colour, and once in the cloud's shadow. */
const PLAIN = 'M0 224V166Q150 156 300 165T600 166T900 163T1200 166V224Z'

const MOTION =
  '@media (prefers-reduced-motion:no-preference){' +
  '.sl-cloud{animation:sl-pass 5s .4s cubic-bezier(.45,0,.3,1) backwards}' +
  '.sl-glow{animation:sl-lit 2.6s 1.4s ease-out backwards}' +
  '.sl-shade{animation:sl-dim 2.6s 1.4s ease-out backwards}}' +
  '@keyframes sl-pass{0%{transform:translateX(-134px)}}' +
  '@keyframes sl-lit{0%{opacity:0}}' +
  '@keyframes sl-dim{0%{opacity:.3}}'

export function SunOverLand({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} height={HEIGHT} width="100%" xmlns="http://www.w3.org/2000/svg">
      <style dangerouslySetInnerHTML={{ __html: MOTION }} />
      {/* Its origin is the middle of the page. */}
      <svg overflow="visible" x="50%">
        <defs>
          <pattern height={HEIGHT} id="sl-far" patternUnits="userSpaceOnUse" width="1200" x="-600">
            <path
              d="M0 224V150L44 146L58 124H168L182 146L240 158H312L336 142L345 116H474L486 137L540 158H664L686 152L708 131H792L804 149L856 159H940L958 141H1044L1062 151H1112L1160 156L1200 150V224Z"
              fill="#c3d3df"
            />
            <path d={PLAIN} fill="#e8b65c" />
          </pattern>
          <pattern height={HEIGHT} id="sl-dark" patternUnits="userSpaceOnUse" width="1200" x="-600">
            <path d={PLAIN} fill="#0a1b2a" />
          </pattern>
          <pattern height={HEIGHT} id="sl-near" patternUnits="userSpaceOnUse" width="1200" x="-600">
            <path d="M0 224V194C160 192 360 202 560 224H700C840 202 1040 196 1200 194V224Z" fill="#0f2638" />
          </pattern>
        </defs>
        <g className="sl-glow">
          <circle cy="84" fill="#f8ead0" r="82" />
          <circle cy="84" fill="#f2d59a" r="60" />
        </g>
        <circle cy="84" fill="#f0b03f" r="40" />
        <path d="M-2400 0H2400V224H-2400Z" fill="url(#sl-far)" />
        {/* The river, from between the mountains to the foot of the page. */}
        <path
          d="M-4 166C8 171 50 170 50 177C50 187 -52 184 -52 199C-52 211 -30 218 -20 224H86C62 215 16 211 16 201C16 190 88 192 88 178C88 168 24 170 8 166Z"
          fill="#2c6b93"
        />
        <path className="sl-shade" d="M-2400 0H2400V224H-2400Z" fill="url(#sl-dark)" opacity="0" />
        {/* Two homes, side by side: one round, one square. The shadow never reaches them. */}
        <path d="M-137 160H-115V179H-137ZM-107 162H-81V179H-107Z" fill="#fbf8f1" />
        <path d="M-143 163Q-133 157 -126 143Q-119 157 -109 163Z" fill="#96600f" />
        <path d="M-111 163L-94 150L-77 163Z" fill="#bb4631" />
        <path d="M-129 179V171A3 3 0 0 1 -123 171V179ZM-97 179V171H-91V179Z" fill="#0f2638" />
        <path d="M-2400 0H2400V224H-2400Z" fill="url(#sl-near)" />
        <path
          className="sl-cloud"
          d="M88 112A15 15 0 0 1 88 82A22 22 0 0 1 121 66A29 29 0 0 1 169 79A17 17 0 0 1 176 112Z"
          fill="#dde7ee"
        />
      </svg>
    </svg>
  )
}
