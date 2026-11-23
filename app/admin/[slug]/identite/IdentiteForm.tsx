"use client";

import { useState } from "react";

type Cfg = Record<string, any>;
const POLICES = ["Arial", "Raleway", "Open Sans", "Poppins", "Roboto", "Lato", "Montserrat", "Inter", "Georgia", "Merriweather"];
const PALETTES: { nom: string; bandeau: string; accent: string }[] = [
  { nom: "Nuit & orange", bandeau: "#30395C", accent: "#FF6701" },
  { nom: "Marine & or", bandeau: "#1F2A44", accent: "#D4A017" },
  { nom: "Forêt & citron", bandeau: "#1E3A2F", accent: "#8CC63F" },
  { nom: "Ardoise & cyan", bandeau: "#2B2D42", accent: "#00A8E8" },
  { nom: "Bordeaux & sable", bandeau: "#5A1E2B", accent: "#E0A458" },
  { nom: "Graphite & corail", bandeau: "#2F2F2F", accent: "#FF6F61" },
];
const hex = (c: unknown, d: string) => (typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c) ? c : d);

function lisible(h: string) {
  const n = parseInt(h.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lum = (x: number) => { const c = x / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const L = () => 0.2126 * lum(r) + 0.7152 * lum(g) + 0.0722 * lum(b);
  while (1.05 / (L() + 0.05) < 3.6 && r + g + b > 0) { r = Math.floor(r * 0.9); g = Math.floor(g * 0.9); b = Math.floor(b * 0.9); }
  return "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
function contraste(fond: string, texte: string) {
  const lum = (h: string) => { const n = parseInt(h.slice(1), 16); const f = (x: number) => { const c = x / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f((n >> 16) & 255) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
  const a = lum(fond), b = lum(texte);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function Couleur({ name, label, hint, value, onChange }: { name: string; label: string; hint?: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <div className="color-row">
        <input id={name} name={name} type="color" value={value} onChange={(e) => onChange(e.target.value)} />
        <input type="text" value={value.toUpperCase()} aria-label={`${label} (code)`} onChange={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && onChange(e.target.value)} className="color-code" />
      </div>
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}

export default function IdentiteForm({ slug, cfg, action, entreprise }: { slug: string; cfg: Cfg; action: (f: FormData) => Promise<void>; entreprise: string }) {
  const i0 = cfg.identite ?? {};
  const [i, setI] = useState({
    nom_agent: i0.nom_agent ?? "Echo", sous_titre: i0.sous_titre ?? "Veille techno et marché",
    objet: i0.objet ?? "{nom_agent} | Veille {entreprise} du {date}", url_logo: i0.url_logo ?? "",
    couleur_bandeau: hex(i0.couleur_bandeau, "#30395C"), couleur_accent: hex(i0.couleur_accent, "#FF6701"),
    couleur_titre: hex(i0.couleur_titre, "#212121"), couleur_texte: hex(i0.couleur_texte, "#3B495B"),
    police_titres: i0.police_titres ?? "Raleway", police_texte: i0.police_texte ?? "Open Sans",
  });
  const set = (k: keyof typeof i) => (v: string) => setI((x) => ({ ...x, [k]: v }));
  const acc = i.couleur_accent, accL = lisible(acc), ban = i.couleur_bandeau;
  const fT = `'${i.police_titres}',Arial,sans-serif`, fX = `'${i.police_texte}',Arial,sans-serif`;
  const cBandeau = contraste(ban, "#FFFFFF"), cAccent = contraste(ban, acc), cTexte = contraste("#FFFFFF", i.couleur_texte);
  const date = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  const objet = i.objet.replace("{nom_agent}", i.nom_agent).replace("{entreprise}", entreprise).replace("{date}", date).replace("{prenom}", "Dan");
  const familles = [...new Set([i.police_titres, i.police_texte])].filter((f) => !["Arial", "Georgia"].includes(f));

  return (
    <form action={action} className="reg">
      {familles.length > 0 && <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?${familles.map((f) => `family=${f.replace(/ /g, "+")}:wght@400;700;800`).join("&")}&display=swap`} />}
      <input type="hidden" name="slug" value={slug} />
      <div className="row between"><h1>Identité du mail</h1><button className="btn p" type="submit">Enregistrer dans le brouillon</button></div>

      <div className="reg-grid">
        <div className="reg-main">
          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">✍️</span><div><h2>Signature</h2><p className="muted">Comment le bulletin se présente dans la boîte de réception.</p></div></header>
            <div className="fields two">
              <div className="field"><label htmlFor="nom_agent">Nom de l&apos;agent</label><input id="nom_agent" name="nom_agent" value={i.nom_agent} onChange={(e) => set("nom_agent")(e.target.value)} required /><div className="hint">Signe le bulletin : Echo, Vigie, Radar…</div></div>
              <div className="field"><label htmlFor="sous_titre">Sous-titre</label><input id="sous_titre" name="sous_titre" value={i.sous_titre} onChange={(e) => set("sous_titre")(e.target.value)} /><div className="hint">Sous le nom, dans le bandeau.</div></div>
              <div className="field" style={{ gridColumn: "1 / -1" }}><label htmlFor="objet">Objet du mail</label><input id="objet" name="objet" value={i.objet} onChange={(e) => set("objet")(e.target.value)} /><div className="hint">Variables : {"{nom_agent}"}, {"{entreprise}"}, {"{date}"}, {"{prenom}"}. Aujourd&apos;hui : <em>{objet}</em></div></div>
              <div className="field" style={{ gridColumn: "1 / -1" }}><label htmlFor="url_logo">Logo (adresse https d&apos;une image PNG)</label><input id="url_logo" name="url_logo" type="url" value={i.url_logo} onChange={(e) => set("url_logo")(e.target.value)} placeholder="https://…/logo.png" /><div className="hint">Vide : le nom de l&apos;entreprise s&apos;affiche en texte. Hauteur conseillée : 30 à 40 px, fond transparent.</div></div>
            </div>
          </section>

          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">🎨</span><div><h2>Couleurs</h2><p className="muted">Choisissez une palette, ou réglez chaque couleur.</p></div></header>
            <div className="palettes">
              {PALETTES.map((p) => (
                <button key={p.nom} type="button" className={`palette${ban === p.bandeau && acc === p.accent ? " on" : ""}`} onClick={() => setI((x) => ({ ...x, couleur_bandeau: p.bandeau, couleur_accent: p.accent }))} title={p.nom}>
                  <span style={{ background: p.bandeau }} /><span style={{ background: p.accent }} /><span className="palette-n">{p.nom}</span>
                </button>
              ))}
            </div>
            <div className="fields two">
              <Couleur name="couleur_bandeau" label="Bandeau" value={ban} onChange={set("couleur_bandeau")} hint="En-tête, pied et « Semaine en bref »." />
              <Couleur name="couleur_accent" label="Accent" value={acc} onChange={set("couleur_accent")} hint="Nom de l'agent, titres de thèmes, boutons." />
              <Couleur name="couleur_titre" label="Titres d'articles" value={i.couleur_titre} onChange={set("couleur_titre")} />
              <Couleur name="couleur_texte" label="Texte" value={i.couleur_texte} onChange={set("couleur_texte")} />
            </div>
            <ul className="checks">
              <li className={cBandeau >= 4.5 ? "ok" : "ko"}>Texte blanc sur le bandeau : contraste {cBandeau.toFixed(1)} {cBandeau >= 4.5 ? "✓ lisible" : "✗ trop faible, foncez le bandeau"}</li>
              <li className={cAccent >= 3 ? "ok" : "ko"}>Accent sur le bandeau : contraste {cAccent.toFixed(1)} {cAccent >= 3 ? "✓" : "✗ le nom de l'agent sera peu visible"}</li>
              <li className={cTexte >= 4.5 ? "ok" : "ko"}>Texte sur fond blanc : contraste {cTexte.toFixed(1)} {cTexte >= 4.5 ? "✓" : "✗ trop clair"}</li>
              {accL !== acc.toLowerCase() && <li className="info">Sur fond blanc, l&apos;accent est automatiquement assombri ({accL.toUpperCase()}) pour rester lisible.</li>}
            </ul>
          </section>

          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">🔤</span><div><h2>Polices</h2><p className="muted">Chargées depuis Google Fonts, avec Arial en secours.</p></div></header>
            <div className="fields two">
              <div className="field"><label htmlFor="police_titres">Titres</label><select id="police_titres" name="police_titres" value={i.police_titres} onChange={(e) => set("police_titres")(e.target.value)}>{POLICES.map((p) => <option key={p}>{p}</option>)}</select></div>
              <div className="field"><label htmlFor="police_texte">Texte</label><select id="police_texte" name="police_texte" value={i.police_texte} onChange={(e) => set("police_texte")(e.target.value)}>{POLICES.map((p) => <option key={p}>{p}</option>)}</select></div>
            </div>
          </section>
        </div>

        <aside className="reg-side">
          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div className="resume-t" style={{ padding: "12px 16px 0" }}>Aperçu en direct</div>
            <div className="apercu-objet"><span className="muted">Objet :</span> {objet}</div>
            <div className="apercu">
              <div style={{ background: ban, padding: "14px 16px 12px", borderBottom: `4px solid ${acc}` }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  {i.url_logo && /^https:\/\//.test(i.url_logo) ? <img src={i.url_logo} alt="" style={{ height: 26 }} /> : <span style={{ fontFamily: fT, fontWeight: 800, fontSize: 17, color: "#fff" }}>{entreprise}</span>}
                  <span style={{ fontFamily: fT, fontWeight: 800, fontSize: 19, color: acc }}>{i.nom_agent}</span>
                </div>
                <div style={{ fontFamily: fX, fontSize: 12, color: "#D3D8E2", marginTop: 5 }}>{i.sous_titre} · <strong style={{ color: "#fff" }}>{date.charAt(0).toUpperCase() + date.slice(1)}</strong></div>
              </div>
              <div style={{ padding: "14px 16px", fontFamily: fX, color: i.couleur_texte, fontSize: 13, lineHeight: 1.5 }}>
                <div style={{ marginBottom: 10 }}>Bonjour Dan,</div>
                <div style={{ background: "#F3F4F7", borderRadius: 8, padding: "8px 10px", marginBottom: 12, fontSize: 12 }}><strong style={{ color: ban }}>3 informations retenues</strong><div style={{ marginTop: 4, display: "flex", gap: 4, flexWrap: "wrap" }}><span style={{ background: "#E3F3E8", color: "#1A6B43", borderRadius: 999, padding: "2px 8px", fontWeight: 700 }}>1 opportunité</span><span style={{ background: "#FFF1E6", color: "#9A3E00", borderRadius: 999, padding: "2px 8px", fontWeight: 700 }}>1 info</span><span style={{ background: "#FBE9E8", color: "#9C2119", borderRadius: 999, padding: "2px 8px", fontWeight: 700 }}>1 risque</span></div></div>
                <div style={{ borderLeft: `3px solid ${acc}`, paddingLeft: 10, marginBottom: 12 }}><div style={{ fontFamily: fT, fontWeight: 800, color: ban, fontSize: 14 }}>L&apos;essentiel du jour</div><div><span style={{ color: acc }}>▸</span> <strong style={{ color: ban }}>Sujet clé</strong> : ce que ça change et l&apos;action attendue.</div></div>
                <div style={{ fontFamily: fT, fontWeight: 800, color: accL, textTransform: "uppercase", fontSize: 12, letterSpacing: ".6px", borderBottom: `2px solid ${acc}`, paddingBottom: 4, marginBottom: 8 }}>Thème d&apos;exemple</div>
                <div style={{ border: "1px solid #E3E6EB", borderRadius: 8, padding: "10px 12px" }}>
                  <span style={{ background: "#FBE9E8", color: "#9C2119", borderRadius: 999, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>Risque · fort</span>
                  <div style={{ fontFamily: fT, fontWeight: 700, fontSize: 15, color: i.couleur_titre, margin: "6px 0 2px" }}>Titre d&apos;un article</div>
                  <div style={{ fontSize: 11, color: "#8A93A5", marginBottom: 6 }}>Source · aujourd&apos;hui</div>
                  <div>Résumé en deux phrases, rédigé par Claude, dans la couleur du texte.</div>
                  <div style={{ borderLeft: `3px solid ${acc}`, background: `${acc}1A`, padding: "6px 8px", margin: "8px 0", fontSize: 12 }}><strong style={{ color: ban }}>Enjeu pour {entreprise} :</strong> une phrase.</div>
                  <span style={{ display: "inline-block", background: acc, color: "#fff", padding: "6px 12px", borderRadius: 6, fontWeight: 700, fontSize: 12 }}>Lire l&apos;article</span>
                </div>
              </div>
              <div style={{ background: ban, color: "#C9CED9", padding: "10px 16px", fontFamily: fX, fontSize: 11 }}><strong style={{ color: "#fff" }}>{i.nom_agent}</strong> · veille automatisée pour {entreprise}</div>
            </div>
            <div style={{ padding: 14 }}><button className="btn p" type="submit" style={{ width: "100%" }}>Enregistrer dans le brouillon</button></div>
          </div>
        </aside>
      </div>
      <div className="row savebar monly"><button className="btn p" type="submit">Enregistrer dans le brouillon</button><span className="muted">Puis « Publier » dans la barre du haut.</span></div>
    </form>
  );
}
