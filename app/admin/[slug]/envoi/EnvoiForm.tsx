"use client";

import { useState } from "react";
import { FOURNISSEURS, fournisseur, type Reglages } from "@/lib/envoi-reglages";

type Props = { slug: string; r: Reglages; motDePasse: boolean; action: (f: FormData) => Promise<void> };

export default function EnvoiForm({ slug, r, motDePasse, action }: Props) {
  const [mode, setMode] = useState(r.mode);
  const [fid, setFid] = useState(r.fournisseur);
  const [hote, setHote] = useState(r.hote);
  const [port, setPort] = useState(String(r.port));
  const [securite, setSecurite] = useState(r.securite);
  const [limite, setLimite] = useState(String(r.limite_jour));
  const [utilisateur, setUtilisateur] = useState(r.utilisateur);
  const f = fournisseur(fid);

  // Choisir un fournisseur remplit le serveur, le port, la sécurité et la limite ; tout reste modifiable.
  const choisir = (id: string) => {
    const p = fournisseur(id);
    setFid(p.id);
    if (p.id !== "manuel") { setHote(p.hote); setPort(String(p.port)); setSecurite(p.securite); }
    setLimite(String(p.limite_jour));
  };

  return (
    <form action={action} className="card" style={{ display: "grid", gap: 18 }}>
      <input type="hidden" name="slug" value={slug} />
      <div>
        <label>Qui envoie les éditions ?</label>
        <div className="row">
          <label className="row" style={{ fontWeight: 400, margin: 0 }}><input type="radio" name="mode" value="claude" checked={mode === "claude"} onChange={() => setMode("claude")} /> Claude, avec le connecteur Gmail (fonctionnement d&apos;origine)</label>
          <label className="row" style={{ fontWeight: 400, margin: 0 }}><input type="radio" name="mode" value="serveur" checked={mode === "serveur"} onChange={() => setMode("serveur")} /> Le serveur Echo, par SMTP (moins de consommation de Claude)</label>
        </div>
        <div className="hint">Avec le serveur, Claude n&apos;a plus à recopier chaque mail : il transmet sa sélection et le serveur met en page et envoie. En cas d&apos;échec, Claude reprend l&apos;envoi par Gmail.</div>
      </div>

      <div className="fields two">
        <div className="field">
          <label htmlFor="fournisseur">Fournisseur</label>
          <select id="fournisseur" name="fournisseur" value={fid} onChange={(e) => choisir(e.target.value)}>
            {FOURNISSEURS.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
          </select>
          <div className="hint">{f.aide}</div>
        </div>
        <div className="field">
          <label htmlFor="limite_jour">Limite d&apos;envois par jour</label>
          <input id="limite_jour" name="limite_jour" type="number" min={1} value={limite} onChange={(e) => setLimite(e.target.value)} />
          <div className="hint">Garde-fou : au-delà, le serveur n&apos;envoie plus et Claude reprend par Gmail.</div>
        </div>
      </div>

      <div className="fields three">
        <div className="field"><label htmlFor="hote">Serveur SMTP</label><input id="hote" name="hote" type="text" value={hote} onChange={(e) => setHote(e.target.value)} placeholder="smtp.exemple.fr" autoComplete="off" /></div>
        <div className="field"><label htmlFor="port">Port</label><input id="port" name="port" type="number" value={port} onChange={(e) => setPort(e.target.value)} /></div>
        <div className="field">
          <label htmlFor="securite">Sécurité</label>
          <select id="securite" name="securite" value={securite} onChange={(e) => setSecurite(e.target.value as typeof securite)}>
            <option value="ssl">SSL / TLS (port 465)</option>
            <option value="starttls">STARTTLS (port 587)</option>
            <option value="aucune">Aucune (déconseillé)</option>
          </select>
        </div>
      </div>

      <div className="fields two">
        <div className="field"><label htmlFor="utilisateur">Identifiant</label><input id="utilisateur" name="utilisateur" type="text" value={utilisateur} onChange={(e) => setUtilisateur(e.target.value)} autoComplete="off" placeholder="adresse@exemple.fr" /></div>
        <div className="field">
          <label htmlFor="mot_de_passe">Mot de passe {motDePasse && <span className="tag ok" style={{ marginLeft: 6 }}>enregistré</span>}</label>
          <input id="mot_de_passe" name="mot_de_passe" type="password" autoComplete="new-password" placeholder={motDePasse ? "Laisser vide pour garder l'actuel" : "Mot de passe ou clé SMTP"} />
          <div className="hint">Enregistré chiffré, jamais réaffiché.{motDePasse && <> · <input type="checkbox" id="oublier" name="oublier" style={{ verticalAlign: "middle" }} /> <label htmlFor="oublier" style={{ display: "inline", fontWeight: 400, fontSize: "inherit", color: "inherit" }}>l&apos;effacer</label></>}</div>
        </div>
      </div>

      <div className="fields three">
        <div className="field"><label htmlFor="expediteur_nom">Nom affiché</label><input id="expediteur_nom" name="expediteur_nom" type="text" defaultValue={r.expediteur_nom} placeholder="Echo – votre entreprise" /></div>
        <div className="field">
          <label htmlFor="expediteur_adresse">Adresse d&apos;expédition</label>
          <input id="expediteur_adresse" name="expediteur_adresse" type="text" defaultValue={r.expediteur_adresse} placeholder={utilisateur || "Vide = l'identifiant"} />
          {f.expediteur_impose && <div className="hint">{f.nom} : doit être l&apos;adresse de l&apos;identifiant.</div>}
        </div>
        <div className="field"><label htmlFor="reponse_a">Adresse de réponse (facultatif)</label><input id="reponse_a" name="reponse_a" type="text" defaultValue={r.reponse_a} placeholder="Où arrivent les réponses des lecteurs" /></div>
      </div>

      <div className="row"><button className="btn p" type="submit">Enregistrer</button></div>
    </form>
  );
}
