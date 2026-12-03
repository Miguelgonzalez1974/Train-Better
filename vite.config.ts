/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';

/** Identificador de la versión desplegada (commit corto + fecha) — se muestra en el perfil para saber si el móvil tiene la última. */
function buildId(): string {
  let sha = (process.env.VERCEL_GIT_COMMIT_SHA ?? '').slice(0, 7);
  if (!sha) {
    try {
      sha = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    } catch {
      sha = 'local';
    }
  }
  return `${sha} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify(buildId()) },
  test: {
    // El motor es TS puro (sin DOM), asi que el entorno node basta y es mas rapido.
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
  plugins: [
    react(),
    VitePWA({
      // `prompt`: la version nueva se descarga y espera; la app avisa («Hay una version nueva · Actualizar», ver `lib/appUpdate.ts`) y el
      // atleta la aplica con un toque. Si no lo hace, se activa sola la proxima vez que abra la app. Antes (`autoUpdate` con skipWaiting)
      // la version nueva tomaba el control sin avisar y la pagina abierta se quedaba con trozos de JS viejos hasta recargar.
      registerType: 'prompt',
      workbox: {
        clientsClaim: true,
        // La app es en español: solo se precachean las fuentes latinas. Los subsets cirílico/
        // griego/vietnamita van con `unicode-range`, así que el navegador nunca los pide aquí —
        // no tiene sentido meterlos en el precache del service worker.
        globIgnores: ['**/*-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese}-*.woff2'],
      },
      includeAssets: ['icons/rex-192.png', 'icons/rex-512.png', 'icons/rex-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/icon.svg', 'icons/emblem.svg'],
      manifest: {
        name: 'Train Better',
        short_name: 'TrainBetter',
        description: 'Entrenador IA de CrossFit: programacion diaria/semanal por bloques',
        theme_color: '#0f172a',
        // El mismo negro del icono, para que la pantalla de arranque del móvil no enseñe un recuadro.
        background_color: '#0a0908',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icons/rex-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/rex-512.png', sizes: '512x512', type: 'image/png' },
          // A sangre y con el dibujo dentro de la zona segura: Android lo recorta a su forma sin ponerle un marco blanco.
          { src: 'icons/rex-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
