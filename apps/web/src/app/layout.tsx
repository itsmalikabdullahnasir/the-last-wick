import type { Metadata, Viewport } from 'next';
import { Atkinson_Hyperlegible_Next, Grenze_Gotisch } from 'next/font/google';
import { InkTouch } from '@/ui/InkTouch';
import './globals.css';

const display = Grenze_Gotisch({ subsets: ['latin'], variable: '--font-display', weight: 'variable' });
const body = Atkinson_Hyperlegible_Next({ subsets: ['latin'], variable: '--font-body', weight: 'variable' });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'https://play-lantern-keepers.vercel.app'),
  title: { default: 'Lantern Keepers', template: '%s · Lantern Keepers' },
  description: 'A co-op game for 2 to 4 keepers. Carry one shared light through a world of living ink, and paint it back to colour together.',
  openGraph: { title: 'Lantern Keepers', description: 'One light. Up to four keepers. A world that forgot its colours.', type: 'website' },
  twitter: { card: 'summary_large_image' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#14141b' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>
        <InkTouch />
        {children}
      </body>
    </html>
  );
}
