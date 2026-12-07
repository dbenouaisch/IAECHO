"use client";

import { useState } from "react";
import { revelerMotDePasse } from "./actions";

/** Mot de passe console d'un client : masqué, affichable (œil) et copiable. La valeur n'est demandée au serveur qu'au clic. */
export default function MotDePasse({ slug, disponible }: { slug: string; disponible: boolean }) {
  const [valeur, setValeur] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [copie, setCopie] = useState(false);
  const [illisible, setIllisible] = useState(false);
  // null = le serveur ne peut pas le relire (clé de chiffrement différente, par exemple après un changement de serveur).
  const charger = async () => {
    if (valeur) return valeur;
    const v = await revelerMotDePasse(slug).catch(() => null);
    setValeur(v);
    setIllisible(!v);
    return v;
  };
  if (!disponible) return (
    <span style={{ display: "block" }}>
      <span className="adm-mdp">••••••••••••</span>
      <span style={{ display: "block", fontSize: 12.5, color: "#9A3E00", marginTop: 2 }}>Enregistré avant cette fonction : pour l&apos;afficher et le copier, redéfinissez-le une fois dans « Changer le mot de passe » ci-dessous (le même convient).</span>
    </span>
  );
  return (
    <span className="mdp">
      <span className="adm-mdp" style={visible ? { letterSpacing: 0, fontFamily: "ui-monospace, Menlo, monospace" } : undefined}>{visible && valeur ? valeur : "••••••••••••"}</span>
      <button type="button" className="btn s mdp-oeil" aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"} title={visible ? "Masquer" : "Afficher"} aria-pressed={visible}
        onClick={async () => { if (visible) return setVisible(false); if (await charger()) { setVisible(true); setTimeout(() => setVisible(false), 30000); } }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />{visible && <path d="M4 4l16 16" />}
        </svg>
      </button>
      <button type="button" className={`btn s${copie ? " copie" : ""}`}
        onClick={async () => { const v = await charger(); if (!v) return; try { await navigator.clipboard.writeText(v); setCopie(true); setTimeout(() => setCopie(false), 1600); } catch { setVisible(true); } }}>
        {copie ? "Copié ✓" : "Copier"}
      </button>
      {illisible && <span role="alert" style={{ display: "block", flexBasis: "100%", fontSize: 12.5, color: "#9A3E00", marginTop: 4 }}>Ce mot de passe ne peut pas être relu sur ce serveur (il a été chiffré par l&apos;ancien serveur). Il marche toujours pour se connecter ; pour le transmettre, définissez-en un nouveau dans « Changer l&apos;identifiant ou le mot de passe » ci-dessous.</span>}
    </span>
  );
}
