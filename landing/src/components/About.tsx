"use client";

import { useReveal } from "./useScrollReveal";

const FEATURES = [
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
      </svg>
    ),
    title: "Recetas Unicas",
    desc: "Cada plato tiene su propia historia. Recetas de casa con nuestro toque especial que no encontraras en otro lugar.",
    num: "01",
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
      </svg>
    ),
    title: "Ambiente Familiar",
    desc: "Trae a tu familia, a tus panas o a tu pareja. Aqui todos se sienten como en casa.",
    num: "02",
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
      </svg>
    ),
    title: "Ingredientes Frescos",
    desc: "Trabajamos con productos frescos del dia para que cada bocado se sienta de verdad.",
    num: "03",
  },
];

const STATS = [
  { value: "11", label: "Categorias" },
  { value: "60+", label: "Platos" },
  { value: "6/7", label: "Dias abiertos" },
  { value: "100%", label: "Sabor garantizado" },
];

export default function About() {
  const ref = useReveal();

  return (
    <section
      id="nosotros"
      ref={ref as React.RefObject<HTMLElement>}
      className="relative py-24 sm:py-32 lg:py-40 overflow-hidden"
    >
      {/* Background treatment */}
      <div className="absolute inset-0 bg-gradient-to-b from-stone-950 via-[#141110] to-stone-950" />
      <div className="absolute top-0 inset-x-0 divider" />

      <div className="relative max-w-7xl mx-auto px-5 sm:px-8">
        {/* ── Header: left-aligned for editorial feel ── */}
        <div className="grid lg:grid-cols-2 gap-8 lg:gap-16 mb-16 sm:mb-20 lg:mb-24">
          <div className="reveal-up">
            <p className="text-amber-500/60 text-[10px] sm:text-xs font-medium tracking-[0.35em] uppercase mb-4 sm:mb-5">
              Sobre nosotros
            </p>
            <h2 className="font-display text-[2.5rem] sm:text-5xl md:text-6xl lg:text-[4.2rem] font-semibold text-white leading-[1.05]">
              Donde el sabor
              <br />
              <span className="gold-text italic">se vive</span>
            </h2>
          </div>
          <div className="reveal-up stagger-2 flex items-end">
            <p className="text-stone-400 text-sm sm:text-base lg:text-lg leading-relaxed max-w-lg">
              Somos un restobar con espiritu de arena. Aqui se viene a comer
              bien, compartir y disfrutar sin complicaciones. Un lugar para
              sentirse como en casa pero con sabores que sorprenden.
            </p>
          </div>
        </div>

        {/* ── Feature cards ── */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 lg:gap-6">
          {FEATURES.map((f, i) => (
            <div
              key={i}
              className={`reveal-scale stagger-${i + 1} group`}
            >
              <div className="glass rounded-2xl p-6 sm:p-7 lg:p-8 h-full relative overflow-hidden transition-all duration-500 hover:border-amber-500/15 hover:shadow-[0_8px_40px_rgba(245,158,11,0.04)]">
                {/* Large number watermark */}
                <span className="absolute -top-2 -right-1 font-display text-[5rem] sm:text-[6rem] font-bold text-white/[0.02] select-none leading-none group-hover:text-amber-500/[0.04] transition-colors duration-700">
                  {f.num}
                </span>

                <div className="relative">
                  <div className="text-amber-500/80 mb-5 group-hover:text-amber-400 transition-colors duration-300">
                    {f.icon}
                  </div>
                  <h3 className="text-white font-semibold text-base sm:text-lg mb-2.5 tracking-tight">
                    {f.title}
                  </h3>
                  <p className="text-stone-500 text-[13px] sm:text-sm leading-relaxed">
                    {f.desc}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* ── Stats ── */}
        <div className="mt-16 sm:mt-20 lg:mt-24 reveal-up stagger-5">
          <div className="border-t border-stone-800/40 pt-10 sm:pt-12">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-y-8 gap-x-4">
              {STATS.map((stat, i) => (
                <div key={i} className="text-center">
                  <span className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold gold-text">
                    {stat.value}
                  </span>
                  <p className="text-stone-600 text-[10px] sm:text-xs mt-1.5 tracking-[0.15em] uppercase">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
