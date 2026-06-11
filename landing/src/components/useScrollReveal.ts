"use client";

import { useEffect, useRef } from "react";

export function useReveal() {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const selectors = [
      ".reveal-up",
      ".reveal-fade",
      ".reveal-scale",
      ".reveal-left",
      ".reveal-right",
    ];

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("revealed");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -60px 0px" }
    );

    selectors.forEach((sel) => {
      el.querySelectorAll(sel).forEach((child) => observer.observe(child));
    });

    return () => observer.disconnect();
  }, []);

  return ref;
}
