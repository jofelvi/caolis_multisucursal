"use client";

import { useReveal } from "./useScrollReveal";

const CONTACT_INFO = [
  {
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
    title: "Direccion",
    lines: ["Centro Hispano", "Maracay, Venezuela"],
  },
  {
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
      </svg>
    ),
    title: "Telefono",
    lines: ["0412-364-1869"],
    href: "tel:+584123641869",
  },
  {
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    title: "Horario",
    lines: ["Lunes a Domingo", "11:00 AM — 11:00 PM"],
  },
];

const SOCIAL = [
  {
    href: "https://instagram.com/arenaRestobarmcy",
    label: "Instagram",
    icon: <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />,
  },
  {
    href: "https://tiktok.com/@arenarestobarMcy",
    label: "TikTok",
    icon: <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />,
  },
  {
    href: "https://wa.me/584123641869",
    label: "WhatsApp",
    icon: <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />,
  },
];

export default function Contact() {
  const ref = useReveal();

  return (
    <section
      id="contacto"
      ref={ref as React.RefObject<HTMLElement>}
      className="relative py-24 sm:py-32 lg:py-40 overflow-hidden"
    >
      <div className="absolute inset-0 bg-gradient-to-b from-stone-950 via-[#141110] to-stone-950" />
      <div className="absolute top-0 inset-x-0 divider" />

      {/* Decorative orb */}
      <div className="orb w-[300px] h-[300px] bg-amber-500/[0.03] bottom-0 right-[-5%]" />

      <div className="relative max-w-7xl mx-auto px-5 sm:px-8">
        {/* Header */}
        <div className="text-center mb-12 sm:mb-16 lg:mb-20 reveal-up">
          <p className="text-amber-500/60 text-[10px] sm:text-xs font-medium tracking-[0.35em] uppercase mb-4">
            Contacto
          </p>
          <h2 className="font-display text-[2.5rem] sm:text-5xl md:text-6xl font-semibold text-white leading-[1.05] mb-3 sm:mb-4">
            Te esperamos en <span className="gold-text italic">la Arena</span>
          </h2>
          <p className="text-stone-500 max-w-md mx-auto text-[13px] sm:text-sm">
            Reserva tu mesa, preguntanos lo que quieras o simplemente
            pasa por aqui.
          </p>
        </div>

        <div className="grid lg:grid-cols-5 gap-10 lg:gap-14 max-w-6xl mx-auto">
          {/* ── Info column ── */}
          <div className="lg:col-span-2 reveal-left stagger-1">
            <div className="space-y-7">
              {CONTACT_INFO.map((item, i) => (
                <div key={i} className="flex items-start gap-4 group">
                  <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-amber-500/[0.06] border border-amber-500/[0.08] flex items-center justify-center text-amber-500/70 group-hover:border-amber-500/20 group-hover:text-amber-500 transition-all duration-300">
                    {item.icon}
                  </div>
                  <div>
                    <h3 className="text-white/90 font-medium text-[13px] sm:text-sm mb-0.5">
                      {item.title}
                    </h3>
                    {item.lines.map((line, j) =>
                      item.href && j === 0 ? (
                        <a
                          key={j}
                          href={item.href}
                          className="block text-stone-500 text-[13px] sm:text-sm hover:text-amber-500 transition-colors"
                        >
                          {line}
                        </a>
                      ) : (
                        <p key={j} className="text-stone-500 text-[13px] sm:text-sm">
                          {line}
                        </p>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="divider my-8" />

            {/* Social */}
            <div>
              <p className="text-stone-600 text-[10px] font-medium tracking-[0.2em] uppercase mb-3">
                Siguenos
              </p>
              <div className="flex gap-2.5">
                {SOCIAL.map((s) => (
                  <a
                    key={s.label}
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={s.label}
                    className="w-10 h-10 rounded-xl bg-white/[0.03] border border-white/[0.05] flex items-center justify-center text-stone-500 hover:text-amber-500 hover:border-amber-500/15 hover:bg-amber-500/[0.04] transition-all duration-300"
                  >
                    <svg className="w-[18px] h-[18px]" fill="currentColor" viewBox="0 0 24 24">
                      {s.icon}
                    </svg>
                  </a>
                ))}
              </div>
            </div>
          </div>

          {/* ── Form column ── */}
          <div className="lg:col-span-3 reveal-right stagger-2">
            <div className="glass rounded-2xl p-6 sm:p-8 lg:p-10">
              <div className="mb-7">
                <h3 className="font-display text-2xl sm:text-[1.7rem] font-semibold text-white mb-1">
                  Reserva tu Mesa
                </h3>
                <p className="text-stone-600 text-[13px] sm:text-sm">
                  Te confirmamos por WhatsApp en minutos
                </p>
              </div>

              <form className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="name" className="block text-stone-500 mb-1.5 text-[10px] sm:text-[11px] font-medium tracking-[0.12em] uppercase">
                      Nombre
                    </label>
                    <input type="text" id="name" className="input-field" placeholder="Tu nombre" />
                  </div>
                  <div>
                    <label htmlFor="phone" className="block text-stone-500 mb-1.5 text-[10px] sm:text-[11px] font-medium tracking-[0.12em] uppercase">
                      Telefono
                    </label>
                    <input type="tel" id="phone" className="input-field" placeholder="0412-000-0000" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="date" className="block text-stone-500 mb-1.5 text-[10px] sm:text-[11px] font-medium tracking-[0.12em] uppercase">
                      Fecha
                    </label>
                    <input type="date" id="date" className="input-field" />
                  </div>
                  <div>
                    <label htmlFor="guests" className="block text-stone-500 mb-1.5 text-[10px] sm:text-[11px] font-medium tracking-[0.12em] uppercase">
                      Personas
                    </label>
                    <select id="guests" className="input-field">
                      <option value="2">2 personas</option>
                      <option value="4">4 personas</option>
                      <option value="6">6 personas</option>
                      <option value="8">8+ personas</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="message" className="block text-stone-500 mb-1.5 text-[10px] sm:text-[11px] font-medium tracking-[0.12em] uppercase">
                    Mensaje <span className="text-stone-700 normal-case tracking-normal">(opcional)</span>
                  </label>
                  <textarea
                    id="message"
                    rows={3}
                    className="input-field resize-none"
                    placeholder="Alguna solicitud especial..."
                  />
                </div>

                <button
                  type="submit"
                  className="btn-shimmer w-full bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold py-3.5 rounded-xl transition-all duration-300 hover:shadow-[0_4px_24px_rgba(245,158,11,0.2)] text-[13px] sm:text-sm tracking-wide"
                >
                  Enviar Reservacion
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
