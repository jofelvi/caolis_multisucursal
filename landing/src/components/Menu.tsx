"use client";

import { useState, useRef, useEffect } from "react";
import { menuData, MenuCategory } from "@/data/menu";
import { useReveal } from "./useScrollReveal";

function CategoryCard({ category }: { category: MenuCategory }) {
  const isPromo = category.isPromo === true;

  return (
    <div className="glass rounded-2xl overflow-hidden transition-all duration-500 hover:border-amber-500/10 hover:shadow-[0_8px_40px_rgba(0,0,0,0.3)]">
      {/* Header */}
      <div className="px-5 py-4 sm:px-6 sm:py-5 border-b border-white/[0.03]">
        <div className="flex items-center gap-2.5">
          {isPromo && (
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.4)]" />
          )}
          <h3 className="font-display text-xl sm:text-2xl font-semibold text-white">
            {category.name}
          </h3>
        </div>
        {category.subtitle && (
          <p className="text-stone-600 text-[11px] sm:text-xs mt-1 leading-relaxed">
            {category.subtitle}
          </p>
        )}
      </div>

      {/* Items */}
      <div className="px-5 sm:px-6 py-2">
        {category.items.map((item, index) => (
          <div
            key={index}
            className="py-3 sm:py-3.5 border-b border-white/[0.03] last:border-0 group/item"
          >
            {/* Name + price row with dot leaders */}
            <div className="flex items-baseline">
              <div className="flex items-center gap-2 flex-shrink-0 max-w-[65%] sm:max-w-[70%]">
                <h4 className="text-white text-[13px] sm:text-sm font-medium truncate">
                  {item.name}
                </h4>
                {isPromo && (
                  <span className="flex-shrink-0 text-[8px] sm:text-[9px] font-bold text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded uppercase tracking-wider">
                    Promo
                  </span>
                )}
              </div>
              {item.price && (
                <>
                  <span className="flex-1 border-b border-dotted border-stone-800 mx-2 sm:mx-3 min-w-[16px] self-center translate-y-[-2px]" />
                  <span className="text-amber-500 font-display text-sm sm:text-base font-semibold whitespace-nowrap flex-shrink-0">
                    {item.price}
                  </span>
                </>
              )}
            </div>

            {/* Description */}
            {item.description && (
              <p className="text-stone-600 text-[11px] sm:text-xs mt-1 leading-relaxed line-clamp-2 group-hover/item:text-stone-500 transition-colors">
                {item.description}
              </p>
            )}

            {/* Options */}
            {item.options && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {item.options.map((opt, j) => (
                  <span
                    key={j}
                    className="inline-flex items-center gap-1 bg-stone-900/60 text-[10px] sm:text-[11px] px-2 py-0.5 rounded-md border border-white/[0.04]"
                  >
                    <span className="text-stone-500">
                      {opt.quantity}
                      {opt.unit ? ` ${opt.unit}` : ""}
                    </span>
                    {opt.price && (
                      <span className="text-amber-500/70 font-medium">{opt.price}</span>
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Menu() {
  const [active, setActive] = useState<string | null>(null);
  const ref = useReveal();
  const scrollRef = useRef<HTMLDivElement>(null);

  const filtered = active
    ? menuData.filter((c) => c.name === active)
    : menuData;

  // Scroll active pill into view on mobile
  useEffect(() => {
    if (!scrollRef.current) return;
    const el = scrollRef.current.querySelector("[data-active='true']") as HTMLElement | null;
    if (el) {
      const container = scrollRef.current;
      const scrollLeft = el.offsetLeft - container.clientWidth / 2 + el.clientWidth / 2;
      container.scrollTo({ left: scrollLeft, behavior: "smooth" });
    }
  }, [active]);

  return (
    <section
      id="menu"
      ref={ref as React.RefObject<HTMLElement>}
      className="relative py-24 sm:py-32 lg:py-40"
    >
      <div className="absolute top-0 inset-x-0 divider" />

      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        {/* Header */}
        <div className="text-center mb-10 sm:mb-14 reveal-up">
          <p className="text-amber-500/60 text-[10px] sm:text-xs font-medium tracking-[0.35em] uppercase mb-4">
            La carta
          </p>
          <h2 className="font-display text-[2.5rem] sm:text-5xl md:text-6xl font-semibold text-white leading-[1.05] mb-3 sm:mb-4">
            Nuestro <span className="gold-text italic">Menu</span>
          </h2>
          <p className="text-stone-500 max-w-md mx-auto text-[13px] sm:text-sm">
            Todo lo que puedes pedir en Arena. Filtra por categoria o
            explora toda la carta.
          </p>
        </div>

        {/* Category pills */}
        <div className="reveal-up stagger-2 mb-10 sm:mb-14">
          <div
            ref={scrollRef}
            className="flex gap-2 overflow-x-auto no-scrollbar pb-1 sm:justify-center sm:flex-wrap scroll-mask px-1"
          >
            <button
              onClick={() => setActive(null)}
              data-active={active === null}
              className={`flex-shrink-0 px-4 py-2 rounded-full text-[11px] sm:text-xs font-medium transition-all duration-300 ${
                active === null
                  ? "pill-active"
                  : "bg-white/[0.03] text-stone-400 border border-white/[0.06] hover:text-stone-200 hover:border-white/[0.1]"
              }`}
            >
              Todos
            </button>
            {menuData.map((cat) => (
              <button
                key={cat.name}
                onClick={() => setActive(cat.name)}
                data-active={active === cat.name}
                className={`flex-shrink-0 px-4 py-2 rounded-full text-[11px] sm:text-xs font-medium transition-all duration-300 ${
                  active === cat.name
                    ? "pill-active"
                    : "bg-white/[0.03] text-stone-400 border border-white/[0.06] hover:text-stone-200 hover:border-white/[0.1]"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Menu grid */}
        <div className="grid md:grid-cols-2 gap-4 sm:gap-5 lg:gap-6 reveal-fade stagger-3">
          {filtered.map((category, index) => (
            <CategoryCard key={`${category.name}-${index}`} category={category} />
          ))}
        </div>
      </div>
    </section>
  );
}
