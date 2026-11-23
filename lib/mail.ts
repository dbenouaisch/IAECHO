/**
 * Gabarit HTML du bulletin Echo, rendu côté serveur pour une mise en page identique chaque jour.
 * Compatible messageries (tableaux, styles en ligne), lisible sur mobile, mode sombre neutralisé.
 */

export type Impact = "opportunite" | "info" | "risque";
export type ArticleMail = {
  theme: string;
  titre: string;
  url?: string;
  source?: string;
  date?: string;
  score?: number;
  impact_type?: Impact | string;
  impact_niveau?: "fort" | "moyen" | "faible" | string;
  resume?: string;
  pour_entreprise?: string;
  action?: string;
  lien_utile?: string;
  lien_hors_sujet?: string;
};

type Identite = {
  nom_agent?: string; sous_titre?: string; objet?: string; couleur_accent?: string; couleur_bandeau?: string;
  couleur_texte?: string; couleur_titre?: string; police_titres?: string; police_texte?: string; url_logo?: string;
};

export type DonneesMail = {
  entreprise: string;
  identite: Identite;
  ordreThemes: string[];
  mode: "test" | "reel";
  prenom?: string;
  dateLongue: string; // « lundi 23 novembre 2026 »
  dateObjet: string; // « lundi 23 novembre »
  essentiel: { sujet?: string; texte: string }[];
  recap?: { tendances?: string[]; echeances?: string[] } | null;
  articles: ArticleMail[];
  rien_de_nouveau?: string | null;
  chiffres_test?: string | null;
  contact?: string | null;
};

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const urlSure = (u?: string) => (u && /^https?:\/\//i.test(u) ? esc(u) : "#");
const couleur = (c: string | undefined, d: string) => (c && /^#[0-9a-f]{6}$/i.test(c) ? c : d);
const police = (p: string | undefined) => (p || "Arial").replace(/[^A-Za-z0-9 \-]/g, "").trim() || "Arial";
const GOOGLE_FONTS = ["Open Sans", "Raleway", "Montserrat", "Lato", "Roboto", "Poppins", "Nunito", "Source Sans 3", "Inter", "Merriweather"];

/** Codes d'impact (fond clair, texte foncé, toujours avec le mot écrit). */
const IMPACTS: Record<string, [string, string, string]> = {
  opportunite: ["#E3F3E8", "#1A6B43", "Opportunité"],
  info: ["#FFF1E6", "#9A3E00", "Info"],
  risque: ["#FBE9E8", "#9C2119", "Risque"],
};
const impactDe = (t?: string) => {
  const k = String(t || "info").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return IMPACTS[k.startsWith("opp") ? "opportunite" : k.startsWith("ris") ? "risque" : "info"];
};
const rangNiveau: Record<string, number> = { fort: 0, moyen: 1, faible: 2 };

/** Assombrit une couleur pour garantir un contraste lisible sur fond blanc. */
function lisible(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lum = (x: number) => { const c = x / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const L = () => 0.2126 * lum(r) + 0.7152 * lum(g) + 0.0722 * lum(b);
  while (1.05 / (L() + 0.05) < 3.6 && r + g + b > 0) { r = Math.floor(r * 0.9); g = Math.floor(g * 0.9); b = Math.floor(b * 0.9); }
  return "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
function teinte(hex: string, part: number): string {
  const n = parseInt(hex.slice(1), 16);
  const m = (c: number) => Math.round(c + (255 - c) * part);
  return "#" + [m((n >> 16) & 255), m((n >> 8) & 255), m(n & 255)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export function objetMail(d: DonneesMail): string {
  const modele = d.identite.objet || "{nom_agent} | Veille {entreprise} du {date}";
  const o = modele.replace(/\{nom_agent\}/g, d.identite.nom_agent || "Echo").replace(/\{entreprise\}/g, d.entreprise)
    .replace(/\{date\}/g, d.dateObjet).replace(/\{prenom\}/g, d.prenom || "").replace(/\s+/g, " ").trim();
  return (d.mode === "test" ? "[Test] " : "") + o;
}

export function rendreMail(d: DonneesMail): { html: string; texte: string; objet: string } {
  const I = d.identite;
  const A = couleur(I.couleur_accent, "#FF6701"), B = couleur(I.couleur_bandeau, "#30395C");
  const T = couleur(I.couleur_texte, "#3B495B"), H = couleur(I.couleur_titre, "#212121");
  const Al = lisible(A);
  const pT = police(I.police_titres), pX = police(I.police_texte);
  const fT = `font-family:'${pT}',Arial,Helvetica,sans-serif;`, fX = `font-family:'${pX}',Arial,Helvetica,sans-serif;`;
  const familles = [...new Set([pT, pX])].filter((f) => GOOGLE_FONTS.includes(f));
  const lienPolices = familles.length ? `<link href="https://fonts.googleapis.com/css2?${familles.map((f) => `family=${f.replace(/ /g, "+")}:wght@400;600;700;800`).join("&")}&display=swap" rel="stylesheet">` : "";
  const agent = I.nom_agent || "Echo";
  const objet = objetMail(d);

  // Tri : thèmes dans l'ordre de la configuration (priorité), puis impact fort d'abord, puis note.
  const ordre = (t: string) => { const i = d.ordreThemes.indexOf(t); return i < 0 ? 999 : i; };
  const articles = [...d.articles].sort((a, b) => ordre(a.theme) - ordre(b.theme)
    || (rangNiveau[a.impact_niveau ?? ""] ?? 3) - (rangNiveau[b.impact_niveau ?? ""] ?? 3) || (b.score ?? 0) - (a.score ?? 0));
  const themes: string[] = [];
  articles.forEach((a) => { if (!themes.includes(a.theme)) themes.push(a.theme); });
  const compte = (k: string) => articles.filter((a) => impactDe(a.impact_type)[2] === IMPACTS[k][2]).length;
  const nbO = compte("opportunite"), nbI = compte("info"), nbR = compte("risque");
  const minutes = Math.max(1, Math.round((articles.reduce((n, a) => n + String(a.resume || "").split(/\s+/).length + 40, 0) + d.essentiel.length * 30) / 220));

  const preheader = d.essentiel[0]
    ? `${d.essentiel[0].sujet ? d.essentiel[0].sujet + " : " : ""}${d.essentiel[0].texte}`
    : articles[0] ? articles[0].titre : d.rien_de_nouveau || `${agent} · ${d.dateLongue}`;

  const pastille = (n: number, sing: string, plur: string, k: string) => n
    ? `<span style="display:inline-block;margin:4px 6px 0 0;padding:5px 12px;border-radius:999px;background:${IMPACTS[k][0]};color:${IMPACTS[k][1]};${fX}font-size:13px;font-weight:700;">${n} ${n > 1 ? plur : sing}</span>` : "";

  const badge = (a: ArticleMail) => {
    const [fond, coul, mot] = impactDe(a.impact_type);
    const niv = a.impact_niveau ? ` · impact ${esc(a.impact_niveau)}` : "";
    return `<span style="display:inline-block;padding:4px 11px;border-radius:999px;background:${fond};color:${coul};${fX}font-size:12px;font-weight:700;letter-spacing:.2px;">${mot}${niv}</span>`;
  };
  const note = (s?: number) => {
    if (!s) return "";
    const v = Math.max(1, Math.min(5, Math.round(s)));
    return `<span style="${fX}font-size:12px;color:#8A93A5;white-space:nowrap;" title="Pertinence ${v}/5">&nbsp;&nbsp;<span style="color:${Al};letter-spacing:1px;">${"●".repeat(v)}</span><span style="color:#D5D9E2;letter-spacing:1px;">${"●".repeat(5 - v)}</span>&nbsp;pertinence ${v}/5</span>`;
  };

  const carte = (a: ArticleMail, i: number) => {
    const meta = [a.source, a.date].filter(Boolean).map(esc).join(" · ");
    const avis = a.lien_utile && a.lien_hors_sujet
      ? `<tr><td style="padding:14px 0 0 0;border-top:1px solid #EEF0F4;${fX}font-size:13px;color:#6B7486;">Cette information vous est utile ?&nbsp;
          <a href="${urlSure(a.lien_utile)}" style="display:inline-block;margin:4px 4px 0 6px;padding:6px 14px;border:1px solid #CFE7D8;border-radius:999px;background:#F2FAF5;color:#1A6B43;text-decoration:none;font-weight:700;">👍&nbsp;Utile</a>
          <a href="${urlSure(a.lien_hors_sujet)}" style="display:inline-block;margin:4px 0 0 0;padding:6px 14px;border:1px solid #E3E6EB;border-radius:999px;background:#FFFFFF;color:#6B7486;text-decoration:none;font-weight:700;">Hors sujet</a></td></tr>` : "";
    return `<tr><td style="padding:0 0 18px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E3E6EB;border-radius:12px;background:#FFFFFF;border-collapse:separate;">
<tr><td class="pad" style="padding:22px 24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td>${badge(a)}${note(a.score)}</td></tr>
<tr><td style="padding:12px 0 6px 0;${fT}font-size:20px;line-height:27px;font-weight:700;color:${H};"><a id="a${i}" href="${urlSure(a.url)}" style="color:${H};text-decoration:none;">${esc(a.titre)}</a></td></tr>
${meta ? `<tr><td style="padding:0 0 12px 0;${fX}font-size:13px;line-height:18px;color:#8A93A5;">${meta}</td></tr>` : ""}
${a.resume ? `<tr><td style="padding:0 0 14px 0;${fX}font-size:16px;line-height:26px;color:${T};">${esc(a.resume)}</td></tr>` : ""}
${a.pour_entreprise || a.action ? `<tr><td style="padding:0 0 16px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="border-left:4px solid ${A};background:${teinte(A, 0.9)};border-radius:0 8px 8px 0;padding:12px 16px;${fX}font-size:15px;line-height:23px;color:${T};">
${a.pour_entreprise ? `<strong style="color:${B};">Pour ${esc(d.entreprise)} :</strong> ${esc(a.pour_entreprise)}` : ""}${a.pour_entreprise && a.action ? "<br>" : ""}${a.action ? `<strong style="color:${B};">Action suggérée :</strong> ${esc(a.action)}` : ""}
</td></tr></table></td></tr>` : ""}
${a.url ? `<tr><td style="padding:0 0 4px 0;"><a href="${urlSure(a.url)}" style="display:inline-block;background:${B};color:#FFFFFF;${fX}font-size:14px;font-weight:700;text-decoration:none;padding:11px 20px;border-radius:8px;">Lire l'article&nbsp;→</a></td></tr>` : ""}
${avis}
</table></td></tr></table></td></tr>`;
  };

  // Sommaire (à partir de 4 articles)
  const sommaire = articles.length >= 4
    ? `<tr><td style="padding:0 0 22px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FA;border-radius:12px;"><tr><td class="pad" style="padding:18px 22px;">
<div style="${fT}font-size:13px;font-weight:800;color:${B};text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;">Au sommaire</div>
${themes.map((th) => `<div style="${fX}font-size:14px;line-height:22px;color:${T};padding:3px 0;"><strong style="color:${B};">${esc(th)}</strong> · ${articles.filter((a) => a.theme === th).length} info${articles.filter((a) => a.theme === th).length > 1 ? "s" : ""}</div>`).join("")}
</td></tr></table></td></tr>` : "";

  const essentiel = d.essentiel.length
    ? `<tr><td style="padding:0 0 24px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${teinte(A, 0.92)};border-radius:12px;border:1px solid ${teinte(A, 0.75)};"><tr><td class="pad" style="padding:20px 22px 12px 22px;">
<div style="${fT}font-size:18px;font-weight:800;color:${Al};margin-bottom:12px;">L'essentiel du jour</div>
${d.essentiel.map((p, i) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:10px;"><tr>
<td width="30" valign="top" style="${fT}font-size:15px;font-weight:800;color:#FFFFFF;"><div style="width:24px;height:24px;line-height:24px;border-radius:12px;background:${Al};text-align:center;">${i + 1}</div></td>
<td valign="top" style="padding-left:8px;${fX}font-size:16px;line-height:24px;color:${T};">${p.sujet ? `<strong style="color:${B};">${esc(p.sujet)}</strong> : ` : ""}${esc(p.texte)}</td></tr></table>`).join("")}
</td></tr></table></td></tr>` : "";

  let corps = "";
  let n = 0;
  for (const th of themes) {
    const liste = articles.filter((a) => a.theme === th);
    corps += `<tr><td style="padding:10px 0 14px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td style="${fT}font-size:15px;font-weight:800;color:${Al};text-transform:uppercase;letter-spacing:1px;border-bottom:3px solid ${A};padding-bottom:8px;">${esc(th)}</td>
<td align="right" valign="bottom" style="${fX}font-size:13px;color:#8A93A5;border-bottom:3px solid ${A};padding-bottom:8px;white-space:nowrap;padding-left:10px;">${liste.length} info${liste.length > 1 ? "s" : ""}</td></tr></table></td></tr>`;
    for (const a of liste) corps += carte(a, n++);
  }
  if (!articles.length) {
    corps = `<tr><td style="padding:6px 0 22px 0;${fX}font-size:16px;line-height:26px;color:${T};">${esc(d.rien_de_nouveau || `Rien de notable sur vos thèmes pour cette période. ${agent} revient vers vous à la prochaine édition.`)}</td></tr>`;
  }

  const rc = d.recap;
  const recap = rc && ((rc.tendances?.length ?? 0) + (rc.echeances?.length ?? 0))
    ? `<tr><td style="padding:6px 0 18px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${B};border-radius:12px;"><tr><td class="pad" style="padding:22px 24px;${fX}font-size:15px;line-height:23px;color:#FFFFFF;">
<div style="${fT}font-size:18px;font-weight:800;color:${A};margin-bottom:12px;">La semaine en bref</div>
${rc.tendances?.length ? `<div style="font-weight:700;margin-bottom:6px;">Tendances</div><ul style="margin:0 0 14px 0;padding-left:20px;">${rc.tendances.map((t) => `<li style="margin:0 0 6px 0;">${esc(t)}</li>`).join("")}</ul>` : ""}
${rc.echeances?.length ? `<div style="font-weight:700;margin-bottom:6px;">Échéances à venir</div><ul style="margin:0;padding-left:20px;">${rc.echeances.map((t) => `<li style="margin:0 0 6px 0;">${esc(t)}</li>`).join("")}</ul>` : ""}
</td></tr></table></td></tr>` : "";

  const enteteGauche = I.url_logo && /^https:\/\//.test(I.url_logo)
    ? `<img src="${esc(I.url_logo)}" alt="${esc(d.entreprise)}" height="40" style="display:block;border:0;height:40px;">`
    : `<span style="${fT}font-size:22px;font-weight:800;color:#FFFFFF;">${esc(d.entreprise)}</span>`;

  const vueEnsemble = articles.length
    ? `<span style="${fX}font-size:14px;font-weight:700;color:${B};margin-right:6px;">${articles.length} information${articles.length > 1 ? "s" : ""} retenue${articles.length > 1 ? "s" : ""}</span>${pastille(nbO, "opportunité", "opportunités", "opportunite")}${pastille(nbI, "info", "infos", "info")}${pastille(nbR, "risque", "risques", "risque")}<span style="${fX}font-size:13px;color:#8A93A5;">&nbsp;· lecture ${minutes} min</span>`
    : `<span style="${fX}font-size:14px;font-weight:700;color:${B};">Aucune information retenue aujourd'hui</span>`;

  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(objet)}</title>${lienPolices}
<style>body{margin:0;padding:0;}a{text-decoration:none;}@media only screen and (max-width:600px){.wrap{padding:0!important}.pad{padding-left:18px!important;padding-right:18px!important}.hpad{padding:20px 18px!important}.agent{font-size:20px!important}}</style></head>
<body style="margin:0;padding:0;background:#EEF0F4;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#EEF0F4;font-size:1px;line-height:1px;">${esc(preheader).slice(0, 180)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF0F4;"><tr><td align="center" class="wrap" style="padding:28px 12px;">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;">
${d.mode === "test" ? `<tr><td style="background:#FFF4D6;color:#7A5300;${fX}font-size:13px;font-weight:700;text-align:center;padding:8px;border-radius:12px 12px 0 0;">Édition de test : non archivée, réservée aux adresses de test</td></tr>` : ""}
<tr><td class="hpad" style="background:${B};${d.mode === "test" ? "" : "border-radius:12px 12px 0 0;"}padding:26px 30px 22px 30px;border-bottom:5px solid ${A};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td valign="middle">${enteteGauche}</td>
<td align="right" valign="middle" class="agent" style="${fT}font-size:26px;font-weight:800;color:${A};">${esc(agent)}</td></tr>
<tr><td colspan="2" style="padding-top:10px;${fX}font-size:14px;line-height:20px;color:#D3D8E2;">${esc(I.sous_titre || "Veille")} · <span style="color:#FFFFFF;font-weight:700;">${esc(d.dateLongue.charAt(0).toUpperCase() + d.dateLongue.slice(1))}</span></td></tr></table>
</td></tr>
<tr><td class="pad" style="background:#FFFFFF;padding:26px 30px 10px 30px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="${fX}font-size:17px;line-height:26px;color:${T};padding:0 0 12px 0;">Bonjour${d.prenom ? " " + esc(d.prenom) : ""},</td></tr>
<tr><td style="padding:0 0 22px 0;line-height:30px;">${vueEnsemble}</td></tr>
${essentiel}${sommaire}${corps}${recap}
${d.chiffres_test ? `<tr><td style="padding:0 0 18px 0;${fX}font-size:13px;line-height:20px;color:#6B7486;background:#F7F8FA;border-radius:8px;"><div style="padding:12px 16px;"><strong>Chiffres du test :</strong> ${esc(d.chiffres_test)}</div></td></tr>` : ""}
</table></td></tr>
<tr><td class="pad" style="background:${B};border-radius:0 0 12px 12px;padding:22px 30px;${fX}font-size:13px;line-height:20px;color:#C9CED9;">
<strong style="color:#FFFFFF;">${esc(agent)}</strong> · veille automatisée pour ${esc(d.entreprise)}, analyse produite par Claude à partir de sources publiques. Vérifiez l'article avant toute décision.
${articles.some((a) => a.lien_utile) ? `<br>Vos clics « Utile » et « Hors sujet » affinent les prochaines éditions.` : ""}
${d.contact ? `<br>Une remarque ? <a href="mailto:${esc(d.contact)}" style="color:${A};">${esc(d.contact)}</a>` : ""}
</td></tr>
</table></td></tr></table></body></html>`.replace(/\n\s*/g, "\n");

  // Version texte
  const L: string[] = [`${agent} · ${I.sous_titre || "Veille"} — ${d.entreprise}`, d.dateLongue, "", `Bonjour${d.prenom ? " " + d.prenom : ""},`, ""];
  if (d.essentiel.length) { L.push("L'ESSENTIEL DU JOUR"); d.essentiel.forEach((p, i) => L.push(`${i + 1}. ${p.sujet ? p.sujet + " : " : ""}${p.texte}`)); L.push(""); }
  for (const th of themes) {
    L.push(th.toUpperCase(), "");
    for (const a of articles.filter((x) => x.theme === th)) {
      L.push(`[${impactDe(a.impact_type)[2]}${a.impact_niveau ? " · " + a.impact_niveau : ""}] ${a.titre}`);
      if (a.source || a.date) L.push([a.source, a.date].filter(Boolean).join(" · "));
      if (a.url) L.push(a.url);
      if (a.resume) L.push(a.resume);
      if (a.pour_entreprise) L.push(`Pour ${d.entreprise} : ${a.pour_entreprise}`);
      if (a.action) L.push(`Action suggérée : ${a.action}`);
      if (a.lien_utile) L.push(`Utile : ${a.lien_utile}`, `Hors sujet : ${a.lien_hors_sujet}`);
      L.push("");
    }
  }
  if (!articles.length) L.push(d.rien_de_nouveau || "Rien de notable sur vos thèmes pour cette période.", "");
  if (rc?.tendances?.length) { L.push("LA SEMAINE EN BREF — Tendances"); rc.tendances.forEach((t) => L.push("- " + t)); L.push(""); }
  if (rc?.echeances?.length) { L.push("Échéances à venir"); rc.echeances.forEach((t) => L.push("- " + t)); L.push(""); }
  if (d.chiffres_test) L.push("Chiffres du test : " + d.chiffres_test, "");
  L.push(`${agent} · analyse produite par Claude${d.contact ? " — remarques : " + d.contact : ""}`);

  return { html, texte: L.join("\n"), objet };
}
