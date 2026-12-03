import { Emblem } from './Brand';

/** Cuánto se queda la bienvenida, como poco, cada vez que se abre la app: lo justo para ver el logo. Si sincronizar tarda más, dura eso. */
export const WELCOME_MS = 1500;

export function Welcome({ message }: { message: string }) {
  return (
    <div data-testid="welcome" className="flex min-h-screen flex-col items-center justify-center gap-5 bg-brand-bg px-4">
      <Emblem className="h-72 max-h-[60vh] w-72 max-w-full object-contain" />
      <p className="text-sm text-neutral-500">{message}</p>
      <div className="h-1 w-32 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
        <div className="h-full w-full animate-welcome rounded-full bg-brand-neon motion-reduce:animate-none" />
      </div>
    </div>
  );
}
