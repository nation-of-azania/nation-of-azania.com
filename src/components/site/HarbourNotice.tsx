import { HarbourLight } from './HarbourLight'

/**
 * The page shown when nothing of the site's can be counted on, neither its
 * stylesheet, its fonts nor its scripts: the static file that answers for
 * a cached page that couldn't be made (src/pages/500.tsx), and the page
 * drawn in the browser when a root layout fails (src/app/global-error.tsx).
 * Its look is written out here, for each to put in its head, and both its
 * ways out are plain links that work without JavaScript: trying again is a
 * link to the address one is already at, query and all. It never tries by
 * itself, since every try is the server's compute, which the free plan
 * meters.
 */

export const HARBOUR_TITLE = 'This page couldn’t be opened · Azania'

/** `hn` goes on the element that fills the window: the body, or what stands for it. */
export const HARBOUR_LOOK = `
body{margin:0}
.hn{min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;background:#fbf8f1;color:#555c6a;color-scheme:light;font:400 1.0625rem/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center;overflow-wrap:break-word;-webkit-font-smoothing:antialiased}
.hn-flag{flex:none;height:3px;background:#d8962c;border-bottom:1px solid #bb4631}
.hn main{flex:1;box-sizing:border-box;width:100%;max-width:36rem;margin:0 auto;padding:clamp(3rem,18vh,13rem) 24px 2rem}
.hn p{margin:0 auto;max-width:27rem;text-wrap:pretty}
.hn .hn-eyebrow{color:#96600f;font-size:.75rem;font-weight:600;letter-spacing:.24em;text-transform:uppercase}
.hn h1{margin:1rem 0;color:#0a1b2a;font:400 clamp(2rem,1.4rem + 2.6vw,2.75rem)/1.15 "Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif;text-wrap:balance}
.hn .hn-ways{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:.5rem 1rem;max-width:none;margin-top:2rem}
.hn a{padding:.625rem 12px;color:#1a4461;font-size:1rem;font-weight:600;text-underline-offset:.3em;text-decoration-color:#d8962c}
.hn a:hover{color:#0a1b2a}
.hn .hn-again{padding:.625rem 24px;background:#14334b;color:#fbf8f1;text-decoration:none}
.hn .hn-again:hover{background:#1a4461;color:#fbf8f1}
.hn a:focus-visible{outline:2px solid #96600f;outline-offset:3px}
.hn svg{flex:none;display:block}
`

export function HarbourNotice() {
  return (
    <>
      <div aria-hidden="true" className="hn-flag" />
      <main>
        <p className="hn-eyebrow">Harbour notice</p>
        <h1>This page couldn’t be opened just now.</h1>
        <p>
          The trouble is at our end, and it nearly always passes within seconds. Nothing has been
          lost.
        </p>
        <p className="hn-ways">
          <a className="hn-again" href="">
            Try again
          </a>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a plain link, so that it works without JavaScript */}
          <a href="/">Return home</a>
        </p>
      </main>
      <HarbourLight />
    </>
  )
}
