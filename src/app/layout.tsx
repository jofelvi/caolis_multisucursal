import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { Providers } from '@/components/providers/Providers';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Caolis POS | Sistema de Gestión Integral',
  description: 'Sistema POS para restaurantes — Punto de venta, control de inventario y gestión multi-sucursal. Desarrollado por OdinCodex.',
  metadataBase: new URL('https://caolis.shop'),
  openGraph: {
    title: 'Caolis POS | Sistema de Gestión Integral',
    description: 'Sistema POS para restaurantes — Punto de venta, control de inventario y gestión multi-sucursal.',
    type: 'website',
    locale: 'es_VE',
    siteName: 'Caolis POS',
    url: 'https://caolis.shop',
    images: [
      {
        url: 'https://caolis.shop/opengraph-image.jpg',
        width: 1200,
        height: 630,
        alt: 'Caolis POS — Sistema de Gestión Integral para Restaurantes',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Caolis POS | Sistema de Gestión Integral',
    description: 'Sistema POS para restaurantes — Punto de venta, control de inventario y gestión multi-sucursal.',
    images: ['https://caolis.shop/opengraph-image.jpg'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
