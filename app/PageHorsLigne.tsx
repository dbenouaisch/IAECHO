'use client';
import { useEffect } from 'react';

/**
 * Installe le petit service worker de l'application (public/sw.js) : il montre la page « Pas de réseau »
 * quand une page ne charge pas. En ligne seulement (jamais en développement).
 */
export function PageHorsLigne({ base }: { base: string }) {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register(`${base}/sw.js`, { scope: `${base}/` }).catch(() => {});
  }, [base]);
  return null;
}
