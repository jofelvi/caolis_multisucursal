"use client";

import Image from "next/image";

const LINKS = [
  { href: "#inicio", label: "Inicio" },
  { href: "#nosotros", label: "Nosotros" },
  { href: "#menu", label: "Menu" },
  { href: "#contacto", label: "Contacto" },
];

export default function Footer() {
  return (
    <footer className="relative">
      <div className="divider" />

      <div className="max-w-7xl mx-auto px-5 sm:px-8 py-10 sm:py-14">
        {/* Main row */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-6 sm:gap-4">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <Image
              src="/images/logo.jpeg"
              alt="Arena Restobar"
              width={32}
              height={32}
              className="w-8 h-8 rounded-full object-cover ring-1 ring-amber-500/15"
            />
            <div className="flex items-baseline gap-1">
              <span className="font-display text-base font-semibold gold-text">ARENA</span>
              <span className="text-[10px] font-light tracking-[0.15em] text-stone-600 uppercase">
                Restobar
              </span>
            </div>
          </div>

          {/* Nav */}
          <nav className="flex items-center gap-5 sm:gap-7">
            {LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-stone-600 hover:text-stone-300 text-[11px] sm:text-xs transition-colors tracking-[0.06em] uppercase"
              >
                {link.label}
              </a>
            ))}
          </nav>
        </div>

        {/* Bottom */}
        <div className="mt-8 pt-6 border-t border-white/[0.03] flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-stone-700 text-[11px] tracking-wide">
            &copy; {new Date().getFullYear()} Arena Restobar. Todos los
            derechos reservados.
          </p>
          <p className="text-stone-800 text-[10px] tracking-wide">
            Maracay, Venezuela
          </p>
        </div>
      </div>
    </footer>
  );
}
