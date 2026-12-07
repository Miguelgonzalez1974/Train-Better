/** La etiqueta de un bloque que lleva el énfasis del diagnóstico del atleta, con su porqué debajo. */
export function EmphasisTag({ label, why }: { label: string; why: string }) {
  return (
    <div className="-mt-1 mb-3">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-orange/[0.12] px-2.5 py-1 text-[11.5px] font-semibold text-brand-orange">
        <span aria-hidden="true">▲</span> {label}
      </span>
      {why && <p className="mt-1.5 text-xs leading-snug text-neutral-500">{why}</p>}
    </div>
  );
}
