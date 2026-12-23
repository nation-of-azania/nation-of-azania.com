<?xml version="1.0" encoding="UTF-8"?>
<!--
  How a feed looks in a browser. A feed reader ignores this; a browser
  that lands on /gov/feed.xml renders the feed through it as a page that
  says what a feed is and how to subscribe, then lists what the feed
  carries, dressed in the paper's own colours and face: the channel says
  which design it wears (azania:design) and which style (azania:style),
  and the body takes them as classes. Browsers without XSLT show the raw
  XML, as they would anyway. Kept to one file with no scripts.
-->
<xsl:stylesheet
  version="1.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:atom="http://www.w3.org/2005/Atom"
  xmlns:dc="http://purl.org/dc/elements/1.1/"
  xmlns:azania="urn:azania:feed"
  exclude-result-prefixes="atom dc azania"
>
  <xsl:output method="html" encoding="UTF-8" indent="yes" doctype-system="about:legacy-compat" />

  <xsl:template match="/rss/channel">
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title><xsl:value-of select="title" /> · RSS feed</title>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Alegreya:ital@0;1&amp;family=Archivo:wght@400;700&amp;family=Courier+Prime:wght@400;700&amp;family=Encode+Sans:wdth,wght@75..125,100..900&amp;family=Fredoka:wght@500;600&amp;family=Grenze+Gotisch:wght@700&amp;family=IBM+Plex+Mono&amp;family=IBM+Plex+Serif:wght@500&amp;family=Newsreader:wght@400;700&amp;family=Source+Sans+3:wght@400;600&amp;family=Stick+No+Bills:wght@800&amp;display=swap"
        />
        <style>
          :root {
            /* The nation's own dress, for the feed of everything: the site's base, as in src/app/(frontend)/globals.css. */
            --ground: #fbf8f1; --panel: #f5efe2; --line: #d6c9ab; --ink: #16191f; --muted: #555c6a;
            --head: #0a1b2a; --accent: #96600f; --rule: #d8962c; --link: #1a4461; --bar: #14334b; --bar-text: #f5efe2;
            --display: 'Alegreya', Georgia, 'Times New Roman', serif; --display-weight: 400;
            --label: 'Source Sans 3', system-ui, sans-serif; --body: 'Source Sans 3', system-ui, sans-serif;
          }
          /* The Azania Gazette: ink on white under the flag's red and a yellow bar, in one family (src/components/gazette/gazette.css). */
          .design-gazette {
            --ground: #ffffff; --panel: #ffffff; --line: #b4c0c8; --ink: #0a1b2a; --muted: #3f5160;
            --head: #0a1b2a; --accent: #0a1b2a; --rule: #ffce00; --link: #0a1b2a; --bar: #ca1a0a; --bar-text: #ffffff;
            --display: 'Encode Sans', Bahnschrift, Arial, sans-serif; --display-weight: 800;
            --body: 'Encode Sans', Bahnschrift, Arial, sans-serif; --label: 'Encode Sans', Bahnschrift, Arial, sans-serif;
            --label-size: 14px; --label-weight: 700; --label-spacing: 0; --label-case: none;
            min-height: 100vh; background: var(--ground); color: var(--ink);
          }
          .design-gazette .strip { border-bottom-width: 10px; }
          .design-gazette h1, .design-gazette h2 { font-stretch: 112%; letter-spacing: -0.02em; }
          .design-gazette .subscribe { border: 2px solid var(--ink); }
          .design-gazette .items li:last-child { border-bottom: 0; }
          .design-gazette .colophon .rule { height: 10px; margin: 0 0 1.25rem; background: var(--rule); }
          .design-gazette .colophon .hair { display: none; }
          /* The Times: black ink and one red on newsprint, its name in blackletter, its labels as they are written. */
          .design-times {
            --ground: #f3f4f2; --panel: #e8eae7; --line: #b9bdbb; --ink: #16181a; --muted: #4a4e52;
            --head: #16181a; --accent: #a3271a; --rule: #a3271a; --link: #a3271a; --bar: #a3271a; --bar-text: #ffffff;
            --display: 'Newsreader', Georgia, 'Times New Roman', serif; --display-weight: 700;
            --body: 'Newsreader', Georgia, 'Times New Roman', serif;
            --label: 'Archivo', 'Helvetica Neue', Arial, sans-serif;
            --label-size: 14px; --label-weight: 700; --label-spacing: 0; --label-case: none;
            --small: 'Archivo', 'Helvetica Neue', Arial, sans-serif;
            --name: 'Grenze Gotisch', 'Newsreader', Georgia, serif;
            /* On the body itself: the page behind it keeps the base's ground and ink. */
            min-height: 100vh; background: var(--ground); color: var(--ink);
          }
          .design-international {
            --ground: #f8f8f5; --panel: #f1f1ed; --line: #e4e4de; --ink: #1b1e22; --muted: #5c636d;
            --head: #1b1e22; --accent: #4a5566; --rule: #2b5f57; --link: #2b5f57; --bar: #f1f1ed; --bar-text: #5c636d;
            --display: 'IBM Plex Serif', Georgia, serif; --display-weight: 500;
            --label: 'IBM Plex Mono', ui-monospace, Menlo, monospace;
          }
          .design-underground {
            --ground: #e7e3da; --panel: #f3e6a1; --line: #5f4694; --ink: #24143f; --muted: #24143f;
            --head: #4a2a8a; --accent: #4a2a8a; --rule: #ff5a36; --link: #4a2a8a; --bar: #24143f; --bar-text: #f3e6a1;
            --display: 'Stick No Bills', 'Arial Narrow', Impact, sans-serif; --display-weight: 800;
            --label: 'Courier Prime', 'Courier New', monospace; --body: 'Courier Prime', 'Courier New', monospace;
          }
          /* Azeegle News: the company's blue on its haze, in its rounded face. */
          .design-hub {
            --ground: #eef6fa; --panel: #ffffff; --line: #cfe6f3; --ink: #0b2a40; --muted: #47627a;
            --head: #0b2a40; --accent: #0f5f93; --rule: #f6a81f; --link: #0f5f93; --bar: #0b2a40; --bar-text: #ffffff;
            --display: 'Fredoka', 'Arial Rounded MT Bold', system-ui, sans-serif; --display-weight: 500;
          }
          /* Cherry Blossom (GirlieTown): rose in the accent's places, the bubbly face for headlines and labels. */
          .style-blossom {
            --panel: #fbe7ee; --line: #f2b4cb; --accent: #9b2f5e; --rule: #e58fb3; --link: #9b2f5e;
            --display: 'Fredoka', 'Arial Rounded MT Bold', system-ui, sans-serif; --display-weight: 600;
            --label: 'Fredoka', system-ui, sans-serif;
          }
          /* In the Gazette, its pink paper with dark cherry on it. */
          .style-blossom.design-gazette {
            --ground: #fbe7ee; --panel: #fbe7ee; --line: #e58fb3; --ink: #3d0b24; --muted: #6e2a4b;
            --head: #3d0b24; --accent: #7d2353; --link: #7d2353; --rule: #ffce00;
          }
          /* On the Times's desks, a sheet of its own: GirlieTea's pink, the guest column's envelope. */
          .style-blossom.design-times {
            --ground: #fbe3ec; --panel: #f8d3e0; --ink: #3d0b24; --muted: #6e2a4b;
            --head: #3d0b24; --accent: #8a1c52; --rule: #8a1c52; --link: #8a1c52; --label-weight: 600; --name: var(--display);
          }
          .style-airmail.design-times {
            --ground: #fcf5e4; --panel: #e3ecfa; --line: #a9c3ef; --ink: #122a5e; --muted: #46567e;
            --head: #122a5e; --accent: #2552b4; --rule: #2552b4; --link: #2552b4;
            --label: 'Courier Prime', 'Courier New', monospace;
          }

          * { box-sizing: border-box; }
          html { background: var(--ground); color: var(--ink); }
          body { margin: 0; font: 17px/1.55 var(--body); -webkit-font-smoothing: antialiased; }
          a { color: var(--link); }
          .wrap { max-width: 44rem; margin: 0 auto; padding: 0 1.25rem; }
          .label {
            font-family: var(--label); font-size: var(--label-size, 11px); font-weight: var(--label-weight, 400);
            letter-spacing: var(--label-spacing, 0.18em); text-transform: var(--label-case, uppercase);
          }

          .strip { background: var(--bar); color: var(--bar-text); border-bottom: 3px solid var(--rule); }
          .strip .wrap { padding-top: 0.9rem; padding-bottom: 0.9rem; font-family: var(--small, inherit); font-size: 14px; }
          .strip strong { font-weight: 600; }
          .strip a { color: inherit; }

          .masthead { padding: 3rem 0 2rem; border-bottom: 3px solid var(--head); }
          .masthead .label { color: var(--accent); margin: 0; }
          .masthead h1 {
            font-family: var(--name, var(--display)); font-weight: var(--display-weight);
            color: var(--head); font-size: clamp(2rem, 6vw, 3rem); line-height: 1.05; margin: 0.6rem 0 0; letter-spacing: -0.01em;
          }
          .masthead h1 a { color: inherit; text-decoration: none; }
          .masthead p.lede { margin: 0.9rem 0 0; font-size: 1.1rem; color: var(--muted); max-width: 36rem; }
          .emblem { float: right; width: 5.5rem; height: 5.5rem; margin: 0 0 1rem 1.5rem; padding: 0.4rem;
            background: var(--panel); border: 1px solid var(--line); object-fit: contain; }

          .subscribe { margin: 1.75rem 0 0; padding: 1rem 1.25rem; background: var(--panel); border: 1px solid var(--line); }
          .subscribe .label { font-family: var(--label); color: var(--accent); margin: 0 0 0.4rem; }
          .subscribe code {
            display: block; font: 15px/1.5 'IBM Plex Mono', ui-monospace, Menlo, monospace; word-break: break-all;
            user-select: all; color: var(--ink);
          }
          .subscribe p { margin: 0.6rem 0 0; font-family: var(--small, inherit); font-size: 14px; color: var(--muted); }

          .items { list-style: none; margin: 0; padding: 0; }
          .items li { padding: 1.5rem 0; border-bottom: 1px solid var(--line); }
          .items .label { color: var(--accent); margin: 0; }
          .items .label time { color: var(--muted); font-weight: 400; }
          .items h2 {
            font-family: var(--display); font-weight: var(--display-weight); color: var(--head);
            font-size: 1.5rem; line-height: 1.2; margin: 0.4rem 0 0; letter-spacing: -0.01em;
          }
          .items h2 a { color: inherit; text-decoration: none; }
          .items h2 a:hover { color: var(--accent); }
          .items p { margin: 0.5rem 0 0; color: var(--ink); }
          .items .by { font-family: var(--small, inherit); font-size: 14px; color: var(--muted); }

          .colophon { padding: 2rem 0 3rem; font-family: var(--small, inherit); font-size: 13px; color: var(--muted); }
          .colophon .rule { height: 3px; background: var(--head); margin-bottom: 2px; }
          .colophon .hair { height: 1px; background: var(--rule); margin-bottom: 1.25rem; }
        </style>
      </head>
      <body class="design-{azania:design} style-{azania:style}">
        <div class="strip">
          <div class="wrap">
            <strong>This is a web feed</strong>, also called an RSS feed. Put its address into a
            feed reader, or a Discord RSS bot, and each new article arrives there as it is published.
          </div>
        </div>

        <main class="wrap">
          <header class="masthead">
            <xsl:if test="image/url and image/width &lt; 1000">
              <img class="emblem" src="{image/url}" alt="" />
            </xsl:if>
            <p class="label">RSS feed</p>
            <h1><a href="{link}"><xsl:value-of select="title" /></a></h1>
            <p class="lede"><xsl:value-of select="description" /></p>
            <div class="subscribe">
              <p class="label">Subscribe</p>
              <code><xsl:value-of select="atom:link[@rel='self']/@href" /></code>
              <p>
                Copy this address into your reader. <a href="{link}">Read it on the site</a> instead,
                or <a href="/feed.xml">follow everything Azania publishes</a>.
              </p>
            </div>
          </header>

          <ol class="items">
            <xsl:for-each select="item">
              <li>
                <p class="label">
                  <xsl:for-each select="category">
                    <xsl:if test="position() &gt; 1"> · </xsl:if>
                    <xsl:value-of select="." />
                  </xsl:for-each>
                  <xsl:if test="pubDate">
                    <xsl:text> · </xsl:text>
                    <time><xsl:value-of select="substring(pubDate, 6, 11)" /></time>
                  </xsl:if>
                </p>
                <h2><a href="{link}"><xsl:value-of select="title" /></a></h2>
                <xsl:if test="description">
                  <p><xsl:value-of select="description" /></p>
                </xsl:if>
                <xsl:if test="dc:creator">
                  <p class="by">By <xsl:value-of select="dc:creator" /></p>
                </xsl:if>
              </li>
            </xsl:for-each>
          </ol>

          <footer class="colophon">
            <div class="rule"></div>
            <div class="hair"></div>
            The <xsl:value-of select="count(item)" /> newest articles of
            <a href="{link}"><xsl:value-of select="title" /></a>, newest first.
            <xsl:choose>
              <xsl:when test="azania:design = 'gazette'"> Published by the Government of Azania.</xsl:when>
              <xsl:otherwise> Published by the Nation of Azania on the Rulercraft realm.</xsl:otherwise>
            </xsl:choose>
          </footer>
        </main>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
