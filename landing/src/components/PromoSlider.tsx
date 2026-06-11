"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { menuData, MenuItem } from "@/data/menu";

const promoItems: MenuItem[] =
  menuData.find((cat) => cat.isPromo)?.items ?? [];

export default function PromoSlider() {
  const [current, setCurrent] = useState(0);
  const [progress, setProgress] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval>>(undefined);
  const DURATION = 5000;

  const goTo = useCallback((i: number) => {
    setCurrent(i);
    setProgress(0);
  }, []);

  const next = useCallback(() => {
    setCurrent((prev) => (prev + 1) % promoItems.length);
    setProgress(0);
  }, []);

  // Autoplay with progress
  useEffect(() => {
    const tick = 50;
    intervalRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          next();
          return 0;
        }
        return prev + (tick / DURATION) * 100;
      });
    }, tick);
    return () => clearInterval(intervalRef.current);
  }, [next]);

  // Touch/swipe
  const touchStartX = useRef(0);
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 50) {
      if (diff > 0) next();
      else setCurrent((prev) => (prev - 1 + promoItems.length) % promoItems.length);
      setProgress(0);
    }
  };

  if (promoItems.length === 0) return null;

  return (
    <div className="w-full max-w-2xl lg:max-w-3xl mx-auto">
      <div
        className="relative overflow-hidden rounded-2xl glass"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Slides */}
        <div
          className="flex transition-transform duration-600 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `translateX(-${current * 100}%)` }}
        >
          {promoItems.map((item, index) => (
            <div key={index} className="w-full flex-shrink-0">
              <div className="flex flex-col">
                {item.image && (
                  <div className="relative w-full h-40 sm:h-52 md:h-64 overflow-hidden">
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full object-cover transition-transform duration-700"
                      style={{ transform: index === current ? "scale(1.02)" : "scale(1)" }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#171412] via-[#171412]/40 to-transparent" />
                    <span className="absolute top-3 left-3 sm:top-4 sm:left-4 bg-amber-500 text-stone-950 text-[9px] sm:text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-[0.15em]">
                      Promo
                    </span>
                  </div>
                )}
                <div className="p-4 sm:p-5 flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <h3 className="text-white font-semibold text-sm sm:text-base md:text-lg leading-tight mb-1">
                      {item.name}
                    </h3>
                    {item.description && (
                      <p className="text-stone-500 text-[11px] sm:text-xs leading-relaxed line-clamp-2">
                        {item.description}
                      </p>
                    )}
                  </div>
                  {item.price && (
                    <span className="font-display text-xl sm:text-2xl md:text-3xl font-bold gold-text whitespace-nowrap">
                      {item.price}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Progress bars */}
        <div className="flex gap-1 px-4 sm:px-5 pb-3 sm:pb-4">
          {promoItems.map((_, index) => (
            <button
              key={index}
              onClick={() => goTo(index)}
              className="relative h-[2px] flex-1 rounded-full overflow-hidden bg-stone-700/40"
              aria-label={`Ir a promo ${index + 1}`}
            >
              <span
                className="absolute inset-y-0 left-0 bg-amber-500 rounded-full transition-[width] duration-100 ease-linear"
                style={{
                  width:
                    index < current
                      ? "100%"
                      : index === current
                      ? `${progress}%`
                      : "0%",
                }}
              />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
