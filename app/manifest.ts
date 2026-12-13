import type { MetadataRoute } from 'next';
import { BASE } from '@/lib/chemin';

/** Manifeste : l'application s'installe sur l'écran d'accueil du téléphone et s'ouvre comme une application. */
// Couleurs du thème (globals.css) recopiées ici : un manifeste ne lit pas les feuilles de style.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Veille Echo · Idéal Audition',
    short_name: 'Echo',
    description: 'La veille du réseau, chaque jour.',
    id: BASE || '/',
    start_url: BASE || '/',
    scope: BASE || '/',
    display: 'standalone',
    lang: 'fr',
    background_color: '#F6F7FA',
    theme_color: '#30395C',
    icons: [
      { src: `${BASE}/icone-192.png`, sizes: '192x192', type: 'image/png' },
      { src: `${BASE}/icone-512.png`, sizes: '512x512', type: 'image/png' },
      { src: `${BASE}/icone-masque-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
