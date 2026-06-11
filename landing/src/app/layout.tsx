import type { Metadata } from "next";
import { Poppins, Cormorant_Garamond } from "next/font/google";
import "./globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-poppins",
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-cormorant",
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "Arena Restobar | Restaurante & Bar en Maracay",
  description:
    "Disfruta de la mejor gastronomia en Arena Restobar. Pizzas artesanales, burgers, parrillas y cocteles en el mejor ambiente de Maracay, Venezuela.",
  keywords: [
    "restaurante maracay",
    "restobar",
    "arena restobar",
    "pizzas maracay",
    "hamburguesas",
    "parrilla",
    "bar maracay",
    "comida venezolana",
  ],
  metadataBase: new URL("https://arenarestobar.com"),
  openGraph: {
    title: "Arena Restobar | Restaurante & Bar en Maracay",
    description:
      "Pizzas artesanales, burgers, parrillas y el mejor ambiente. Ven a Arena Restobar.",
    type: "website",
    locale: "es_VE",
    siteName: "Arena Restobar",
    url: "https://arenarestobar.com",
    images: [
      {
        url: "/opengraph-image.jpg",
        width: 1200,
        height: 630,
        alt: "Arena Restobar - Restaurante & Bar en Maracay",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Arena Restobar | Restaurante & Bar en Maracay",
    description:
      "Pizzas artesanales, burgers, parrillas y el mejor ambiente. Ven a Arena Restobar.",
    images: ["/opengraph-image.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="scroll-smooth">
      <body
        className={`${poppins.variable} ${cormorant.variable} font-sans antialiased noise`}
      >
        {children}
      </body>
    </html>
  );
}
