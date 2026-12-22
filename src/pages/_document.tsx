import { Head, Html, Main, NextScript } from 'next/document'

/** The document around ./500.tsx, for the sake of its language: Next's own names none. */
export default function Document() {
  return (
    <Html lang="en">
      <Head />
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
