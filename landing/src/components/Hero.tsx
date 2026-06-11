"use client";

import Image from "next/image";
import PromoSlider from "./PromoSlider";

export default function Hero() {
  return (
    <section
      id="inicio"
      className="relative min-h-[100dvh] flex flex-col items-center justify-center overflow-hidden"
    >
      {/* ── Background layers ── */}
      <div className="orb w-[500px] h-[500px] bg-amber-500/[0.06] -top-32 right-[-10%] sm:right-[-5%]"
        style={{ animation: "pulse-glow 10s ease-in-out infinite" }}
      />
      <div className="orb w-[300px] h-[300px] bg-amber-600/[0.04] bottom-24 left-[-8%]"
        style={{ animation: "pulse-glow 12s ease-in-out 4s infinite" }}
      />

      {/* Radial vignette */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_0%,#0c0a09_70%)]" />

      {/* Subtle geometric accent */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(600px,90vw)] h-[min(600px,90vw)] border border-amber-500/[0.04] rounded-full pointer-events-none"
        style={{ animation: "spin-slow 120s linear infinite" }}
      />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(420px,70vw)] h-[min(420px,70vw)] border border-amber-500/[0.03] rounded-full pointer-events-none"
        style={{ animation: "spin-slow 90s linear infinite reverse" }}
      />

      {/* ── Content ── */}
      <div className="relative z-10 text-center px-5 sm:px-8 max-w-4xl mx-auto w-full pt-28 sm:pt-32 pb-8">
        {/* Logo */}
        <div className="anim-1 mb-8 sm:mb-10">
          <Image
            src="/images/logo.jpeg"
            alt="Arena Restobar"
            width={140}
            height={140}
            className="w-24 h-24 sm:w-32 sm:h-32 md:w-36 md:h-36 rounded-full mx-auto object-cover ring-2 ring-amber-500/15 shadow-[0_0_80px_rgba(245,158,11,0.1)]"
            priority
          />
        </div>

        {/* Eyebrow */}
        <p className="anim-2 text-amber-500/60 text-[10px] sm:text-xs font-medium tracking-[0.4em] uppercase mb-5 sm:mb-6">
          Restaurante & Karaoke y algo mas..
        </p>

        {/* Title */}
        <h1 className="anim-2 font-display leading-none mb-1">
          <span className="block text-[3.5rem] sm:text-[5.5rem] md:text-[7rem] lg:text-[8.5rem] font-bold gold-text tracking-[-0.02em]">
            ARENA
          </span>
        </h1>
        <p className="anim-3 text-[13px] sm:text-base md:text-lg font-light tracking-[0.5em] sm:tracking-[0.6em] text-stone-500 uppercase">
          Restobar
        </p>

        {/* Decorative line */}
        <div className="expand-line w-16 sm:w-20 h-[1px] bg-gradient-to-r from-transparent via-amber-500/60 to-transparent mx-auto my-7 sm:my-9" />

        {/* Tagline */}
        <p className="anim-3 font-display italic text-xl sm:text-2xl md:text-3xl lg:text-[2.2rem] text-stone-200 mb-3 sm:mb-4 font-light leading-snug">
          Entra a la arena del sabor
        </p>
        <p className="anim-4 text-stone-500 max-w-md mx-auto text-[13px] sm:text-sm md:text-base leading-relaxed mb-9 sm:mb-11">
          Pizzas artesanales, burgers de autor, parrilla a la brasa y los
          mejores tragos de la ciudad.
        </p>

        {/* CTAs */}
        <div className="anim-5 flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center items-center">
          <a
            href="#menu"
            className="btn-shimmer group inline-flex items-center gap-2.5 bg-amber-500 text-stone-950 font-semibold px-7 sm:px-9 py-3 sm:py-3.5 rounded-full transition-all duration-300 hover:bg-amber-400 hover:shadow-[0_4px_32px_rgba(245,158,11,0.3)] text-sm"
          >
            Ver Menu
            <svg
              className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-y-0.5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </a>
          <a
            href="https://wa.me/584123641869"
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex items-center gap-2 border border-stone-700 text-stone-300 hover:border-amber-500/40 hover:text-amber-400 font-medium px-7 sm:px-9 py-3 sm:py-3.5 rounded-full transition-all duration-300 text-sm"
          >
            <svg className="w-4 h-4 opacity-70 group-hover:opacity-100 transition-opacity" fill="currentColor" viewBox="0 0 24 24">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
            </svg>
            Reservar Mesa
          </a>
        </div>

        {/* Promo Slider */}
        <div className="anim-6 mt-10 sm:mt-14">
          <PromoSlider />
        </div>
      </div>

      {/* Scroll indicator */}
      <div className="absolute bottom-5 sm:bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 anim-6">
        <span className="text-[9px] tracking-[0.2em] uppercase text-stone-600">Scroll</span>
        <div className="w-[1px] h-8 overflow-hidden">
          <div className="w-full h-full bg-amber-500/50" style={{ animation: "scroll-line 2s ease-in-out infinite" }} />
        </div>
      </div>
    </section>
  );
}
