import { Crest } from '@/components/site/Crest'
import { feedHref, type SiteNav } from '@/lib/site'

/**
 * The Gazette's footer: the crest on the strip, the motto and what the
 * Gazette is. Under it, on a ground of its own, one line that isn't the
 * Government's but the website's: the only place the Gazette says that all
 * this is a game (docs/CONTRACT.md → The Gazette).
 */
export function Footer({ nav }: { nav: SiteNav }) {
  return (
    <>
      <footer className="gz-row gz-footer">
        <div className="gz-side">
          <Crest />
        </div>
        <div className="gz-main">
          <div className="gz-cols">
            <div>
              <p className="gz-motto">Portus omnibus: a haven for all</p>
              <p>In the Gazette the Government of Azania publishes its decrees, news and documents.</p>
            </div>
            <div>
              <a className="gz-link gz-tap" href={feedHref(nav.top)} type="application/rss+xml">
                Follow by RSS
              </a>
              <p>
                © {new Date().getFullYear()} The Nation of Azania.
                <br />
                Powered by Azeegle Gov.
              </p>
            </div>
          </div>
        </div>
      </footer>
      <aside aria-label="About this website" className="gz-row gz-aside">
        <p className="gz-main">
          Out of character: Azania is a nation played on Rulercraft, a Minecraft server. To visit, join{' '}
          <strong>play.rulercraft.com</strong>.
        </p>
      </aside>
    </>
  )
}
