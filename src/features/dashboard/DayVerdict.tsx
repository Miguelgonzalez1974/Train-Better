/**
 * La frase de hoy en palabras, bajo los aros: lo que dice el consejo del día (`dayAdvice`, que lee lo mismo que los aros y el semáforo del
 * coach, así que no los contradice) en dos líneas: lo importante y, en gris, el porqué. Los números quedan al tocar un aro.
 */
export function DayVerdict({ lead, reason }: { lead: string; reason: string }) {
  return (
    <p className="px-3 text-center" data-testid="day-verdict">
      <span className="block text-[15px] font-semibold leading-snug text-white">{lead}</span>
      {reason && <span className="mt-0.5 block text-xs leading-snug text-neutral-400">{reason}</span>}
    </p>
  );
}

/**
 * Lo primero del día cuando aún no hay check-in: es el bloque grande de la pantalla y tiene el único botón de color. La sesión de hoy
 * espera debajo, pequeña (ver `SessionCard` con `quiet`).
 */
export function CheckinHero({ onOpen }: { onOpen: () => void }) {
  return (
    <section className="day-card flex w-full flex-col px-4 py-4" aria-label="Check-in de hoy" data-testid="checkin-hero">
      <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-500">Primero</span>
      <h3 className="mt-1.5 text-[21px] font-bold leading-tight text-white">Check-in de hoy</h3>
      <p className="mt-1 text-[13px] leading-snug text-neutral-400">30 segundos · ajusta tu sesión de hoy</p>
      <button
        type="button"
        onClick={onOpen}
        className="mt-3.5 min-h-12 w-full rounded-xl bg-brand-orange py-3 text-[15px] font-bold text-black transition-colors hover:bg-brand-orange-dark active:scale-[0.98]"
        data-testid="checkin-start"
      >
        Hacer el check-in
      </button>
    </section>
  );
}
