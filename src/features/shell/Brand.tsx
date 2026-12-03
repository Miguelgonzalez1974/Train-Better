/**
 * La marca de la app: Rex enfadado y medio sol. Son dibujos fijos en `public/icons` (llevan su propio fondo negro, así que se ven igual en
 * tema claro y oscuro). `Emblem` lleva el nombre dentro y es para los tamaños grandes; `AppMark` es el icono, sin letras, para los pequeños.
 */
export function Emblem({ className = '' }: { className?: string }) {
  return <img src="/icons/emblem.svg" alt="Train Better" className={className} />;
}

export function AppMark({ className = '' }: { className?: string }) {
  return <img src="/icons/icon.svg" alt="" aria-hidden="true" className={className} />;
}
