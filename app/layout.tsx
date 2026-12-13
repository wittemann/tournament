import type { Metadata } from 'next';
import { Barlow, Barlow_Condensed } from 'next/font/google';
import Header from './Header';
import Nav from './Nav';
import './globals.css';

const barlow = Barlow({
  weight: ['400', '500', '600', '700'],
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-barlow',
});

const barlowCondensed = Barlow_Condensed({
  weight: ['600', '700'],
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-barlow-condensed',
});

export const metadata: Metadata = {
  title: 'Bretten Kangaroos Xmas-Ball',
  description: 'Spielplan für den Bretten Kangaroos Xmas-Ball',
  // See translate="no" below; Chrome reads this one for its offer to translate.
  other: { google: 'notranslate' },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="de"
      // Browser translation replaces React's text nodes; the next live update
      // then crashed the page (Sentry, 2026-12-12: 18 times in Chrome).
      translate="no"
      className={`${barlow.variable} ${barlowCondensed.variable}`}
    >
      <body className="bg-base-200 text-base-content min-h-screen">
        {/* Phone column on every screen size (no desktop layout); the page itself is the ground. */}
        <div className="max-w-[480px] mx-auto">
          <Header />
          <Nav />
          <div className="px-4 py-4">{children}</div>
        </div>
      </body>
    </html>
  );
}
