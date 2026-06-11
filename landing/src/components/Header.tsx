"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";

const NAV_LINKS = [
  { href: "#inicio", label: "Inicio" },
  { href: "#nosotros", label: "Nosotros" },
  { href: "#menu", label: "Menu" },
  { href: "#contacto", label: "Contacto" },
];

export default function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState("inicio");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Track active section
  useEffect(() => {
    const sections = ["inicio", "nosotros", "menu", "contacto"];
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        });
      },
      { threshold: 0.3, rootMargin: "-80px 0px -40% 0px" }
    );

    sections.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);

  const close = useCallback(() => setOpen(false), []);

  // Lock body scroll when mobile menu is open
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  return (
    <>
      <header
        className={`fixed top-0 inset-x-0 z-50 transition-all duration-500 ${
          scrolled
            ? "bg-stone-950/90 backdrop-blur-xl border-b border-white/[0.04] py-3"
            : "bg-transparent py-5 lg:py-6"
        }`}
      >
        <nav className="max-w-7xl mx-auto px-5 sm:px-8 flex items-center justify-between">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2.5 z-10">
            <Image
              src="/images/logo.jpeg"
              alt="Arena Restobar"
              width={44}
              height={44}
              className={`rounded-full object-cover ring-1 ring-amber-500/25 transition-all duration-500 ${
                scrolled ? "w-8 h-8 sm:w-9 sm:h-9" : "w-10 h-10 sm:w-11 sm:h-11"
              }`}
            />
            <div className="flex items-baseline gap-1">
              <span className="font-display text-lg sm:text-xl font-semibold gold-text tracking-wide">
                ARENA
              </span>
              <span className="hidden sm:inline text-[11px] font-light tracking-[0.2em] text-stone-500 uppercase">
                Restobar
              </span>
            </div>
          </Link>

          {/* Desktop links */}
          <ul className="hidden lg:flex items-center gap-0.5">
            {NAV_LINKS.map((link) => {
              const isActive = activeSection === link.href.slice(1);
              return (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className={`relative px-4 xl:px-5 py-2 text-[13px] font-medium tracking-[0.08em] uppercase transition-colors duration-300 ${
                      isActive ? "text-amber-500" : "text-stone-400 hover:text-white"
                    }`}
                  >
                    {link.label}
                    <span
                      className={`absolute bottom-0 left-1/2 -translate-x-1/2 h-[2px] bg-amber-500 rounded-full transition-all duration-500 ${
                        isActive ? "w-4" : "w-0"
                      }`}
                    />
                  </a>
                </li>
              );
            })}
            <li className="ml-5">
              <a
                href="https://wa.me/584123641869"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-shimmer inline-flex items-center gap-2 px-6 py-2.5 bg-amber-500 text-stone-950 text-[13px] font-semibold rounded-full hover:bg-amber-400 transition-all duration-300 hover:shadow-[0_4px_24px_rgba(245,158,11,0.25)]"
              >
                Reservar
              </a>
            </li>
          </ul>

          {/* Mobile hamburger */}
          <button
            onClick={() => setOpen(!open)}
            className="lg:hidden relative z-10 w-10 h-10 flex items-center justify-center"
            aria-label="Menu"
          >
            <div className="relative w-5 h-3.5">
              <span
                className={`absolute left-0 w-full h-[1.5px] bg-white rounded transition-all duration-400 ${
                  open ? "top-1/2 -translate-y-1/2 rotate-45" : "top-0"
                }`}
              />
              <span
                className={`absolute left-0 top-1/2 -translate-y-1/2 w-full h-[1.5px] bg-white rounded transition-all duration-300 ${
                  open ? "opacity-0 scale-x-0" : "opacity-100"
                }`}
              />
              <span
                className={`absolute left-0 w-full h-[1.5px] bg-white rounded transition-all duration-400 ${
                  open ? "bottom-1/2 translate-y-1/2 -rotate-45" : "bottom-0"
                }`}
              />
            </div>
          </button>
        </nav>
      </header>

      {/* ── Full-screen mobile menu ── */}
      <div
        className={`fixed inset-0 z-40 mobile-overlay transition-all duration-500 lg:hidden ${
          open ? "opacity-100 visible" : "opacity-0 invisible"
        }`}
      >
        <nav className="flex flex-col items-center justify-center h-full gap-2">
          {NAV_LINKS.map((link, i) => (
            <a
              key={link.href}
              href={link.href}
              onClick={close}
              className={`text-2xl sm:text-3xl font-display font-semibold tracking-wide transition-all duration-500 ${
                open
                  ? "opacity-100 translate-y-0"
                  : "opacity-0 translate-y-4"
              } ${
                activeSection === link.href.slice(1)
                  ? "gold-text"
                  : "text-stone-300 hover:text-white"
              }`}
              style={{ transitionDelay: open ? `${150 + i * 80}ms` : "0ms" }}
            >
              {link.label}
            </a>
          ))}
          <a
            href="https://wa.me/584123641869"
            target="_blank"
            rel="noopener noreferrer"
            onClick={close}
            className={`mt-6 btn-shimmer inline-flex items-center gap-2 px-8 py-3.5 bg-amber-500 text-stone-950 font-semibold rounded-full text-sm transition-all duration-500 ${
              open ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
            }`}
            style={{ transitionDelay: open ? "470ms" : "0ms" }}
          >
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
            </svg>
            Reservar Mesa
          </a>
        </nav>
      </div>
    </>
  );
}
