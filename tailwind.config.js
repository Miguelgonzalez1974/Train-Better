/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        // Grotesca de rendimiento para cifras y titulares — el "92 kg", el nombre del día, las etiquetas de bloque.
        display: ['"Space Grotesk Variable"', '"Inter Variable"', 'system-ui', 'sans-serif'],
      },
      keyframes: {
        // Cambio de sección dentro de una pantalla con pestañas: el contenido sube suavemente.
        'section-in': {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        // Aparición de los menús desplegables: nacen en la esquina del botón que los abre.
        'menu-in': {
          '0%': { opacity: '0', transform: 'scale(0.96) translateY(-4px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        // Rex, la mascota del coach: respira, parpadea, late al pensar y levanta la barra al celebrar.
        'rex-bob': { '0%, 100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-3px)' } },
        'rex-blink': { '0%, 92%, 100%': { transform: 'scaleY(1)' }, '95%': { transform: 'scaleY(0.1)' } },
        'rex-pulse': { '0%, 100%': { transform: 'scale(1)' }, '50%': { transform: 'scale(1.5)' } },
        'rex-lift': { '0%, 100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-5px)' } },
        // Los aros «laten» cada pocos segundos mientras Rex no ha conseguido que se toquen.
        'ring-hint': { '0%, 55%, 100%': { transform: 'scale(1)' }, '75%': { transform: 'scale(1.07)' } },
        // La barrita de la bienvenida mientras se abre la app.
        welcome: { '0%': { width: '8%' }, '100%': { width: '100%' } },
      },
      animation: {
        welcome: 'welcome 1.5s ease-out forwards',
        'rex-bob': 'rex-bob 2.4s ease-in-out infinite',
        'rex-blink': 'rex-blink 4s infinite',
        'rex-pulse': 'rex-pulse 0.8s infinite',
        'rex-lift': 'rex-lift 1s ease-in-out infinite',
        'ring-hint': 'ring-hint 2.6s ease-in-out infinite',
        'menu-in': 'menu-in 140ms ease-out',
        'section-in': 'section-in 200ms ease-out',
      },
      colors: {
        // Colores resueltos por variable CSS para poder cambiar de tema (oscuro por defecto, claro
        // opcional con [data-theme="light"] en <html>). Los valores viven en `src/index.css`. Solo se
        // redefinen `white` y `neutral 100-600` (casi siempre texto) — el resto de `neutral` y `black`
        // se quedan con el default de Tailwind, que ya funciona en ambos temas.
        white: 'rgb(var(--c-white) / <alpha-value>)',
        neutral: {
          100: 'rgb(var(--c-n-100) / <alpha-value>)',
          200: 'rgb(var(--c-n-200) / <alpha-value>)',
          300: 'rgb(var(--c-n-300) / <alpha-value>)',
          400: 'rgb(var(--c-n-400) / <alpha-value>)',
          500: 'rgb(var(--c-n-500) / <alpha-value>)',
          600: 'rgb(var(--c-n-600) / <alpha-value>)',
        },
        // Colores de ESTADO: un tono por significado en toda la app (bien / atención / mal / información). Los valores, por tema,
        // viven en `src/index.css` (--c-state-*). El naranja de marca (`brand.orange`) es solo de acción; el dorado, del coach.
        good: 'rgb(var(--c-state-good) / <alpha-value>)',
        warn: 'rgb(var(--c-state-mid) / <alpha-value>)',
        bad: 'rgb(var(--c-state-low) / <alpha-value>)',
        info: 'rgb(var(--c-state-cool) / <alpha-value>)',
        sleep: 'rgb(var(--c-sleep) / <alpha-value>)',
        brand: {
          bg: 'rgb(var(--c-brand-bg) / <alpha-value>)',
          surface: 'rgb(var(--c-brand-surface) / <alpha-value>)',
          surfaceMuted: 'rgb(var(--c-brand-surface-muted) / <alpha-value>)',
          border: 'rgb(var(--c-brand-border) / <alpha-value>)',
          orange: { DEFAULT: 'rgb(var(--c-brand-orange) / <alpha-value>)', dark: 'rgb(var(--c-brand-orange-dark) / <alpha-value>)' },
          gold: { DEFAULT: 'rgb(var(--c-brand-gold) / <alpha-value>)', soft: 'rgb(var(--c-brand-gold-soft) / <alpha-value>)' },
          neon: { DEFAULT: 'rgb(var(--c-brand-neon) / <alpha-value>)', soft: 'rgb(var(--c-brand-neon-soft) / <alpha-value>)' },
        },
      },
    },
  },
  plugins: [],
};
