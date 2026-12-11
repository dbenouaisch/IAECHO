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
  lien_lire?: string;
  confirmations?: number;
  proximite?: string;
  dossier?: string;
};

/** Un point de « L'essentiel du jour » : le fait (`texte`) puis ce qu'il change (`change`). `url` = article concerné, `dossier` = dossier suivi concerné. */
export type PointEssentiel = { sujet?: string; texte: string; change?: string; impact?: Impact | string; source?: string; url?: string; dossier?: string };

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
  /** Rôle du lecteur (destinataires[].role) : s'il est renseigné, les articles qui ont une action pour lui passent d'abord et les autres vont dans « Panorama du secteur ». */
  role?: string | null;
  dateLongue: string; // « lundi 23 novembre 2026 »
  dateObjet: string; // « lundi 23 novembre »
  /** Lecteur non quotidien : « Depuis le vendredi 4 décembre », affiché sous la date quand le mail reprend des articles des jours précédents. */
  periode?: string | null;
  essentiel: PointEssentiel[];
  recap?: { tendances?: string[]; echeances?: string[] } | null;
  articles: ArticleMail[];
  rien_de_nouveau?: string | null;
  chiffres_test?: string | null;
  contact?: string | null;
  /** « Décisions attendues » : l'action, qui et pour quand. `url` = adresse de l'article concerné : sa fiche ne redit alors pas l'action. */
  decisions?: { titre: string; responsable?: string; echeance?: string; enjeu?: string; url?: string }[];
  dossiers?: { nom: string; etat: string; echeance?: string }[];
  /** « Ça avance » : faits nouveaux de dossiers suivis, une ligne chacun. */
  suivis?: { dossier: string; fait: string; lien?: string; url?: string; source?: string; date?: string }[];
  /** « Échéances » : échéances des dossiers suivis à 7 jours et issues encore attendues (calculé par le serveur). */
  agenda?: { quand: string; libelle: string; dossier: string; attente?: boolean; prioritaire?: boolean }[];
  tendances?: { nom: string; type: string; constat: string; analyse?: string | null; villes?: string | null; articles: { titre: string; url?: string; source?: string }[] }[];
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
  // Même règle que sansAccents (lib/texte.ts), recopiée : ce fichier reste sans import pour être testé tel quel dans Node.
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
  // Le fait du jour dans l'objet : le lecteur sait s'il doit ouvrir le mail.
  const fait = String(d.essentiel[0]?.sujet ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  return (d.mode === "test" ? "[Test] " : "") + o + (fait ? ` · ${fait}` : "");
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
  const role = String(d.role ?? "").trim();
  const aAction = (a: ArticleMail) => (role && String(a.action ?? "").trim() ? 0 : 1);
  const articles = [...d.articles].sort((a, b) => ordre(a.theme) - ordre(b.theme) || aAction(a) - aAction(b)
    || (rangNiveau[a.impact_niveau ?? ""] ?? 3) - (rangNiveau[b.impact_niveau ?? ""] ?? 3) || (b.score ?? 0) - (a.score ?? 0));
  // Ce qui est déjà dit en tête de mail n'est pas redit plus bas : repères par adresse d'article et par dossier.
  const cle = (u?: string) => String(u ?? "").trim().replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase();
  const nomCle = (s?: string) => String(s ?? "").trim().toLowerCase();
  const parUrl = new Map(d.articles.filter((a) => cle(a.url)).map((a) => [cle(a.url), a] as const));
  const urlsEssentiel = new Set(d.essentiel.filter((p) => p.change).map((p) => cle(p.url)).filter(Boolean));
  const urlsDecisions = new Set((d.decisions ?? []).map((x) => cle(x.url)).filter(Boolean));
  const enTete = (a: ArticleMail) => !!cle(a.url) && urlsEssentiel.has(cle(a.url));
  const decide = (a: ArticleMail) => !!cle(a.url) && urlsDecisions.has(cle(a.url));
  const dossiersEssentiel = new Set(d.essentiel.map((p) => nomCle(p.dossier)).filter(Boolean));
  const suivis = (d.suivis ?? []).filter((x) => !dossiersEssentiel.has(nomCle(x.dossier)));
  // Rôle renseigné : rien n'est retiré. Les articles sans action pour ce rôle passent dans « Panorama du secteur », en fin de mail.
  const aUneAction = (a: ArticleMail) => !!String(a.action ?? "").trim();
  const avecPanorama = !!role && articles.some(aUneAction) && articles.some((a) => !aUneAction(a));
  const principaux = avecPanorama ? articles.filter(aUneAction) : articles;
  const panorama = avecPanorama ? articles.filter((a) => !aUneAction(a)) : [];
  const themes: string[] = [];
  principaux.forEach((a) => { if (!themes.includes(a.theme)) themes.push(a.theme); });
  const compte = (k: string) => articles.filter((a) => impactDe(a.impact_type)[2] === IMPACTS[k][2]).length;
  const nbO = compte("opportunite"), nbI = compte("info"), nbR = compte("risque");
  const minutes = Math.max(1, Math.round((articles.reduce((n, a) => n + String(a.resume || "").split(/\s+/).length + 40, 0) + d.essentiel.length * 30) / 220));

  const preheader = d.essentiel[0]
    ? `${d.essentiel[0].sujet ? d.essentiel[0].sujet + " : " : ""}${d.essentiel[0].texte}`
    : articles[0] ? articles[0].titre : d.rien_de_nouveau || `${agent} · ${d.dateLongue}`;

  // ——— Gabarit « mobile d'abord » : fonds en attribut bgcolor (Outlook), marges serrées, colonne de texte large.
  const cell = (bg: string, style: string, inner: string, cls = "") =>
    `<td${cls ? ` class="${cls}"` : ""} bgcolor="${bg}" style="background-color:${bg};${style}">${inner}</td>`;
  const tab = (inner: string, style = "") => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;${style}">${inner}</table>`;

  const pastille = (n: number, sing: string, plur: string, k: string) =>
    `<span style="display:inline-block;margin:6px 6px 0 0;padding:4px 11px;border-radius:999px;background-color:${IMPACTS[k][0]};color:${IMPACTS[k][1]};${fX}font-size:13px;line-height:18px;font-weight:700;white-space:nowrap;">${n}&nbsp;${n > 1 ? plur : sing}</span>`;

  const badge = (a: ArticleMail) => {
    const [fond, coul, mot] = impactDe(a.impact_type);
    const niv = a.impact_niveau ? ` · ${esc(a.impact_niveau)}` : "";
    return `<span style="display:inline-block;padding:3px 10px;border-radius:999px;background-color:${fond};color:${coul};${fX}font-size:12px;line-height:17px;font-weight:700;white-space:nowrap;">${mot}${niv}</span>`;
  };
  const note = (s?: number) => {
    if (!s) return "";
    const v = Math.max(1, Math.min(5, Math.round(s)));
    return `<span style="${fX}font-size:12px;line-height:17px;color:#8A93A5;white-space:nowrap;">&nbsp;&nbsp;<span style="color:${Al};">${"●".repeat(v)}</span><span style="color:#D5D9E2;">${"●".repeat(5 - v)}</span>&nbsp;${v}/5</span>`;
  };

  const carte = (a: ArticleMail, i: number) => {
    const meta = [a.source, a.date].filter(Boolean).map(esc).join(" · ");
    // Une information par endroit : l'enjeu déjà donné dans l'essentiel et l'action déjà dans « Décisions attendues » ne sont pas redits.
    const pe = enTete(a) ? "" : a.pour_entreprise, act = decide(a) ? "" : a.action;
    const enjeu = pe || act
      ? `<tr><td style="padding:0 0 14px 0;">${tab(`<tr>${cell(teinte(A, 0.9), `border-left:3px solid ${A};padding:10px 12px;${fX}font-size:15px;line-height:22px;color:${T};`,
          `${pe ? `<strong style="color:${B};">Enjeu pour ${esc(d.entreprise)}&nbsp;:</strong> ${esc(pe)}` : ""}${pe && act ? `<br>` : ""}${act ? `<strong style="color:${B};">À faire&nbsp;:</strong> ${esc(act)}` : ""}`)}</tr>`)}</td></tr>` : "";
    const avis = a.lien_utile && a.lien_hors_sujet
      ? `<tr><td style="padding:12px 0 0 0;border-top:1px solid #EEF0F4;${fX}font-size:13px;line-height:20px;color:#6B7486;">Utile pour vous&nbsp;?
<a href="${urlSure(a.lien_utile)}" style="display:inline-block;margin:6px 4px 0 6px;padding:5px 12px;border:1px solid #CFE7D8;border-radius:999px;background-color:#F2FAF5;color:#1A6B43;text-decoration:none;font-weight:700;white-space:nowrap;">👍&nbsp;Utile</a><a href="${urlSure(a.lien_hors_sujet)}" style="display:inline-block;margin:6px 0 0 0;padding:5px 12px;border:1px solid #E3E6EB;border-radius:999px;background-color:#FFFFFF;color:#6B7486;text-decoration:none;font-weight:700;white-space:nowrap;">Hors&nbsp;sujet</a></td></tr>` : "";
    return `<tr><td style="padding:0 0 14px 0;">${tab(`<tr>${cell("#FFFFFF", "border:1px solid #E3E6EB;border-radius:10px;padding:16px 18px;", tab(`
<tr><td style="line-height:17px;">${badge(a)}${note(a.score)}${a.confirmations && a.confirmations >= 2 ? `<span style="display:inline-block;margin-left:6px;padding:3px 9px;border-radius:999px;background-color:#EEF0F4;color:${B};${fX}font-size:11px;line-height:17px;font-weight:700;white-space:nowrap;">✓ ${a.confirmations} sources</span>` : ""}${a.proximite ? `<span style="display:inline-block;margin-left:6px;padding:3px 9px;border-radius:999px;background-color:${teinte(A, 0.85)};color:${Al};${fX}font-size:11px;line-height:17px;font-weight:700;white-space:nowrap;">📍 ${esc(a.proximite)}</span>` : ""}</td></tr>
<tr><td style="padding:10px 0 4px 0;${fT}font-size:18px;line-height:24px;font-weight:700;color:${H};"><a id="a${i}" href="${urlSure(a.lien_lire ?? a.url)}" style="color:${H};text-decoration:none;">${esc(a.titre)}</a></td></tr>
${meta ? `<tr><td style="padding:0 0 10px 0;${fX}font-size:13px;line-height:18px;color:#8A93A5;">${meta}</td></tr>` : ""}
${a.resume ? `<tr><td style="padding:0 0 12px 0;${fX}font-size:15px;line-height:23px;color:${T};">${esc(a.resume)}</td></tr>` : ""}
${enjeu}
${a.url ? `<tr><td style="padding:0 0 2px 0;"><a href="${urlSure(a.lien_lire ?? a.url)}" style="display:inline-block;background-color:${A};color:#FFFFFF;${fX}font-size:14px;line-height:20px;font-weight:700;text-decoration:none;padding:9px 18px;border-radius:7px;">Lire l'article</a></td></tr>` : ""}
${avis}`), "card")}</tr>`)}</td></tr>`;
  };

  const sommaire = articles.length >= 8
    ? `<tr><td style="padding:0 0 18px 0;">${tab(`<tr>${cell("#F3F4F7", "border-radius:10px;padding:12px 16px;",
        `<div style="${fT}font-size:12px;line-height:16px;font-weight:800;color:${B};text-transform:uppercase;letter-spacing:1px;padding-bottom:4px;">Au sommaire</div>
${themes.map((th) => { const k = principaux.filter((a) => a.theme === th).length; return `<div style="${fX}font-size:14px;line-height:21px;color:${T};">${esc(th)} <span style="color:#8A93A5;">· ${k}</span></div>`; }).join("")}${panorama.length ? `<div style="${fX}font-size:14px;line-height:21px;color:#6B7486;">Panorama du secteur <span style="color:#8A93A5;">· ${panorama.length}</span></div>` : ""}`)}</tr>`)}</td></tr>` : "";

  // « L'essentiel du jour » : le fait, puis ce qu'il change. L'action n'y figure pas (« Décisions attendues »).
  const pointEssentiel = (p: PointEssentiel, i: number) => {
    const art = parUrl.get(cle(p.url));
    const lien = art ? art.lien_lire ?? art.url : p.url;
    const source = p.source
      ? lien && /^https?:/i.test(lien) ? ` <a href="${urlSure(lien)}" style="color:${Al};text-decoration:underline;font-size:13px;white-space:nowrap;">${esc(p.source)}</a>` : ` <span style="color:#8A93A5;font-size:13px;">${esc(p.source)}</span>`
      : "";
    const sujet = p.sujet ? `<strong style="color:${B};">${esc(p.sujet)}</strong>&nbsp;: ` : "";
    if (!p.change) return `<div style="${fX}font-size:15px;line-height:22px;color:${T};padding:0 0 8px 0;"><span style="color:${A};font-weight:800;">▸</span>&nbsp;${sujet}${esc(p.texte)}${source}</div>`;
    const [fond, coul, mot] = impactDe(p.impact);
    const etiquette = p.impact ? `<span style="display:inline-block;margin-right:6px;padding:1px 9px;border-radius:999px;background-color:${fond};color:${coul};${fX}font-size:12px;line-height:18px;font-weight:700;white-space:nowrap;">${mot}</span>` : "";
    return `<div style="${fX}font-size:15px;line-height:22px;color:${T};padding:${i ? "9px" : "0"} 0 9px 0;${i ? "border-top:1px solid #EEF0F4;" : ""}">${etiquette}${sujet}${esc(p.texte)}${source}
<div style="padding-top:3px;"><span style="color:${A};font-weight:800;">▸</span>&nbsp;<strong style="color:${B};">Ce que ça change&nbsp;:</strong> ${esc(p.change)}</div></div>`;
  };
  const essentiel = d.essentiel.length
    ? `<tr><td style="padding:0 0 18px 0;">${tab(`<tr><td style="border-left:3px solid ${A};padding:2px 0 2px 14px;">
<div style="${fT}font-size:17px;line-height:22px;font-weight:800;color:${B};padding-bottom:8px;">L'essentiel du jour</div>
${d.essentiel.map(pointEssentiel).join("")}
</td></tr>`)}</td></tr>` : "";


  const suivisBloc = suivis.length
    ? `<tr><td style="padding:0 0 18px 0;">${tab(`<tr>${cell("#F3F4F7", "border-radius:10px;padding:14px 16px;",
        `<div style="${fT}font-size:17px;line-height:22px;font-weight:800;color:${B};padding-bottom:2px;">Ça avance</div>
<div style="${fX}font-size:12px;line-height:17px;color:#6B7486;padding-bottom:4px;">Les dossiers que vous suivez : seulement ce qui est nouveau.</div>
${suivis.map((x, i) => `<div style="padding:8px 0;${i ? "border-top:1px solid #E3E6EB;" : ""}${fX}font-size:15px;line-height:22px;color:${T};"><strong style="color:${B};">${esc(x.dossier)}</strong>&nbsp;: ${esc(x.fait)}${(x.lien ?? x.url) ? ` <a href="${urlSure(x.lien ?? x.url)}" style="color:${Al};text-decoration:underline;white-space:nowrap;">${esc([x.source, x.date].filter(Boolean).join(", ") || "Lire")}</a>` : x.source || x.date ? ` <span style="color:#8A93A5;font-size:13px;">${esc([x.source, x.date].filter(Boolean).join(", "))}</span>` : ""}</div>`).join("")}`)}</tr>`)}</td></tr>` : "";

  const agendaBloc = d.agenda?.length
    ? `<tr><td style="padding:0 0 18px 0;">${tab(`<tr>${cell("#FFFFFF", "border:1px solid #E3E6EB;border-radius:10px;padding:14px 16px;",
        `<div style="${fT}font-size:17px;line-height:22px;font-weight:800;color:${B};padding-bottom:2px;">Échéances</div>
<div style="${fX}font-size:12px;line-height:17px;color:#6B7486;padding-bottom:4px;">Vos dossiers suivis, dans les 7 prochains jours.</div>
${tab(d.agenda.map((x, i) => {
          const pill = x.attente
            ? `background-color:#EEF0F4;color:#4A5468;`
            : /^(Aujourd|Demain)/.test(x.quand) ? `background-color:${teinte(A, 0.85)};color:${Al};` : `background-color:#EEF0F4;color:${B};`;
          return `<tr><td valign="top" width="112" style="padding:9px 10px 9px 0;${i ? "border-top:1px solid #EEF0F4;" : ""}"><span style="display:inline-block;padding:3px 9px;border-radius:999px;${pill}${fX}font-size:12px;line-height:17px;font-weight:700;">${esc(x.quand)}</span></td>
<td valign="top" style="padding:9px 0;${i ? "border-top:1px solid #EEF0F4;" : ""}${fX}font-size:15px;line-height:22px;color:${T};">${x.prioritaire ? `<span style="color:${A};font-weight:800;">●</span>&nbsp;` : ""}${esc(x.libelle)}${x.attente ? ` <span style="color:#6B7486;">: résultat pas encore connu.</span>` : ""}<div style="font-size:12.5px;line-height:18px;color:#8A93A5;">${esc(x.dossier)}</div></td></tr>`;
        }).join(""))}`)}</tr>`)}</td></tr>` : "";

  const decisions = d.decisions?.length
    ? `<tr><td style="padding:0 0 18px 0;">${tab(`<tr>${cell(B, `border-radius:10px;padding:16px 18px;${fX}font-size:15px;line-height:22px;color:#FFFFFF;`,
        `<div style="${fT}font-size:17px;line-height:22px;font-weight:800;color:${A};padding-bottom:8px;">Décisions attendues</div>
${d.decisions.map((x, i) => {
          const art = parUrl.get(cle(x.url));
          const qui = [x.responsable ? `Qui : ${esc(x.responsable)}` : "", x.echeance ? `Pour quand : ${esc(x.echeance)}` : "",
            art ? `<a href="${urlSure(art.lien_lire ?? art.url)}" style="color:#FFFFFF;text-decoration:underline;">Lire l'article</a>` : ""].filter(Boolean).join(" · ");
          return `<div style="padding:8px 0;${i ? "border-top:1px solid rgba(255,255,255,.14);" : ""}"><div style="font-weight:700;">${i + 1}. ${esc(x.titre)}</div>${qui ? `<div style="font-size:13px;color:#D3D8E2;">${qui}</div>` : ""}</div>`;
        }).join("")}`)}</tr>`)}</td></tr>` : "";
  const tendancesBloc = d.tendances?.length
    ? `<tr><td style="padding:0 0 18px 0;">${tab(`<tr>${cell("#FFF7EF", `border-radius:10px;border:1px solid #F3D3B8;padding:14px 16px;`,
        `<div style="${fT}font-size:17px;line-height:22px;font-weight:800;color:${B};padding-bottom:2px;">Tendances émergentes</div>
<div style="${fX}font-size:12px;line-height:17px;color:#6B7486;padding-bottom:6px;">Ce que plusieurs articles disent ensemble, y compris ceux qui ne vous ont pas été envoyés.</div>
${d.tendances.map((x, i) => `<div style="padding:10px 0 4px 0;${i ? "border-top:1px solid #F3D3B8;" : ""}">
<div style="${fX}font-size:15px;line-height:21px;color:${T};"><strong style="color:${B};">${esc(x.nom)}</strong> <span style="font-size:12px;color:${Al};font-weight:700;">· ${esc(x.type)}</span></div>
<div style="${fX}font-size:13px;line-height:19px;color:#6B7486;">${esc(x.constat)}</div>
${x.analyse ? `<div style="${fX}font-size:15px;line-height:22px;color:${T};padding-top:4px;">${esc(x.analyse)}</div>` : ""}
${x.villes ? `<div style="${fX}font-size:13px;line-height:19px;color:${T};padding-top:4px;">Villes où vous êtes présent citées&nbsp;: <strong>${esc(x.villes)}</strong></div>` : ""}
${x.articles.map((a) => `<div style="${fX}font-size:13px;line-height:19px;padding-top:4px;"><a href="${urlSure(a.url)}" style="color:${B};text-decoration:underline;">${esc(a.titre)}</a>${a.source ? ` <span style="color:#8A93A5;">· ${esc(a.source)}</span>` : ""}</div>`).join("")}</div>`).join("")}`)}</tr>`)}</td></tr>` : "";

  const dossiersBloc = d.dossiers?.length
    ? `<tr><td style="padding:0 0 18px 0;">${tab(`<tr>${cell("#F3F4F7", "border-radius:10px;padding:14px 16px;",
        `<div style="${fT}font-size:15px;line-height:20px;font-weight:800;color:${B};padding-bottom:6px;">Dossiers suivis</div>
${d.dossiers.map((x) => `<div style="${fX}font-size:14px;line-height:21px;color:${T};padding:4px 0;"><strong style="color:${B};">${esc(x.nom)}</strong> — ${esc(x.etat)}${x.echeance ? ` <span style="color:${Al};font-weight:700;">· ${esc(x.echeance)}</span>` : ""}</div>`).join("")}`)}</tr>`)}</td></tr>` : "";

  let corps = "";
  let n = 0;
  for (const th of themes) {
    const liste = principaux.filter((a) => a.theme === th);
    corps += `<tr><td style="padding:8px 0 10px 0;">${tab(`<tr>
<td style="${fT}font-size:14px;line-height:19px;font-weight:800;color:${Al};text-transform:uppercase;letter-spacing:.6px;border-bottom:2px solid ${A};padding-bottom:6px;">${esc(th)}</td>
<td align="right" valign="bottom" style="${fX}font-size:12px;line-height:19px;color:#8A93A5;border-bottom:2px solid ${A};padding-bottom:6px;padding-left:8px;white-space:nowrap;">${liste.length}&nbsp;info${liste.length > 1 ? "s" : ""}</td></tr>`)}</td></tr>`;
    for (const a of liste) corps += carte(a, n++);
  }
  if (panorama.length) {
    corps += `<tr><td style="padding:14px 0 4px 0;">${tab(`<tr>
<td style="${fT}font-size:14px;line-height:19px;font-weight:800;color:${B};text-transform:uppercase;letter-spacing:.6px;border-bottom:2px solid #C9CED9;padding-bottom:6px;">Panorama du secteur</td>
<td align="right" valign="bottom" style="${fX}font-size:12px;line-height:19px;color:#8A93A5;border-bottom:2px solid #C9CED9;padding-bottom:6px;padding-left:8px;white-space:nowrap;">${panorama.length}&nbsp;info${panorama.length > 1 ? "s" : ""}</td></tr>`)}</td></tr>
<tr><td style="padding:6px 0 10px 0;${fX}font-size:13px;line-height:19px;color:#6B7486;">Pour information&nbsp;: l'actualité du jour hors de votre périmètre (${esc(role)}), sans action attendue de votre part.</td></tr>
<tr><td style="padding:0 0 14px 0;">${tab(`<tr>${cell("#FFFFFF", "border:1px solid #E3E6EB;border-radius:10px;padding:4px 18px;", tab(panorama.map((a, k) => {
      const i = n++;
      const meta = [a.theme, a.source, a.date].filter(Boolean).map(esc).join(" · ");
      return `<tr><td style="padding:12px 0;${k ? "border-top:1px solid #EEF0F4;" : ""}">
<div style="line-height:17px;padding-bottom:4px;">${badge(a)}</div>
<div style="${fX}font-size:15px;line-height:21px;font-weight:700;"><a id="a${i}" href="${urlSure(a.lien_lire ?? a.url)}" style="color:${H};text-decoration:none;">${esc(a.titre)}</a></div>
${meta ? `<div style="${fX}font-size:12px;line-height:17px;color:#8A93A5;padding-top:2px;">${meta}</div>` : ""}
${a.resume ? `<div style="${fX}font-size:14px;line-height:21px;color:${T};padding-top:6px;">${esc(a.resume)}</div>` : ""}
${a.lien_utile && a.lien_hors_sujet ? `<div style="${fX}font-size:12px;line-height:18px;padding-top:6px;"><a href="${urlSure(a.lien_utile)}" style="color:#1A6B43;text-decoration:none;font-weight:700;">👍&nbsp;Utile</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="${urlSure(a.lien_hors_sujet)}" style="color:#6B7486;text-decoration:none;font-weight:700;">Hors&nbsp;sujet</a></div>` : ""}
</td></tr>`;
    }).join("")))}</tr>`)}</td></tr>`;
  }
  if (!articles.length) {
    corps = `<tr><td style="padding:4px 0 18px 0;${fX}font-size:15px;line-height:23px;color:${T};">${esc(d.rien_de_nouveau || `Rien de notable sur vos thèmes pour cette période. ${agent} revient vers vous à la prochaine édition.`)}</td></tr>`;
  }

  const rc = d.recap;
  const recap = rc && ((rc.tendances?.length ?? 0) + (rc.echeances?.length ?? 0))
    ? `<tr><td style="padding:4px 0 16px 0;">${tab(`<tr>${cell(B, `border-radius:10px;padding:16px 18px;${fX}font-size:15px;line-height:22px;color:#FFFFFF;`,
        `<div style="${fT}font-size:17px;line-height:22px;font-weight:800;color:${A};padding-bottom:8px;">La semaine en bref</div>
${rc.tendances?.length ? `<div style="font-weight:700;padding-bottom:4px;">Tendances</div>${rc.tendances.map((t) => `<div style="padding:0 0 6px 0;"><span style="color:${A};">▸</span>&nbsp;${esc(t)}</div>`).join("")}` : ""}
${rc.echeances?.length ? `<div style="font-weight:700;padding:6px 0 4px 0;">Échéances à venir</div>${rc.echeances.map((t) => `<div style="padding:0 0 6px 0;"><span style="color:${A};">▸</span>&nbsp;${esc(t)}</div>`).join("")}` : ""}`)}</tr>`)}</td></tr>` : "";

  const marque = I.url_logo && /^https:\/\//.test(I.url_logo)
    ? `<img src="${esc(I.url_logo)}" alt="${esc(d.entreprise)}" height="30" style="display:block;border:0;height:30px;">`
    : `<span style="${fT}font-size:20px;line-height:26px;font-weight:800;color:#FFFFFF;">${esc(d.entreprise)}</span>`;
  const dateCap = d.dateLongue.charAt(0).toUpperCase() + d.dateLongue.slice(1);

  const vueEnsemble = `<tr><td style="padding:0 0 18px 0;">${tab(`<tr>${cell("#F3F4F7", "border-radius:10px;padding:10px 14px 12px 14px;",
    `<div style="${fX}font-size:15px;line-height:21px;font-weight:700;color:${B};">${articles.length ? `${articles.length} information${articles.length > 1 ? "s" : ""} retenue${articles.length > 1 ? "s" : ""}<span style="font-size:13px;font-weight:400;color:#8A93A5;"> · ${minutes}&nbsp;min de lecture</span>` : "Aucune information retenue aujourd'hui"}</div>
${articles.length ? `<div>${pastille(nbO, "opportunité", "opportunités", "opportunite")}${pastille(nbI, "info", "infos", "info")}${pastille(nbR, "risque", "risques", "risque")}</div>` : ""}`)}</tr>`)}</td></tr>`;

  const html = `<!DOCTYPE html><html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="X-UA-Compatible" content="IE=edge"><meta name="x-apple-disable-message-reformatting"><meta name="format-detection" content="telephone=no,date=no,address=no"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(objet)}</title>${lienPolices}
<style>body{margin:0!important;padding:0!important;width:100%!important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}a{text-decoration:none;}
@media only screen and (max-width:620px){.outer{padding:0!important}.shell{border-radius:0!important}.pad{padding-left:14px!important;padding-right:14px!important}.head{padding:14px 14px 12px 14px!important}.card{padding:14px 14px!important}}</style></head>
<body style="margin:0;padding:0;background-color:#EEF0F4;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;color:#EEF0F4;font-size:1px;line-height:1px;">${esc(preheader).slice(0, 180)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#EEF0F4" style="background-color:#EEF0F4;"><tr><td align="center" class="outer" style="padding:20px 10px;">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0" class="shell" style="max-width:640px;width:100%;">
${d.mode === "test" ? `<tr>${cell("#FFF4D6", `color:#7A5300;${fX}font-size:12px;line-height:16px;font-weight:700;text-align:center;padding:6px 10px;`, "Édition de test · non archivée")}</tr>` : ""}
<tr>${cell(B, `padding:18px 22px 14px 22px;border-bottom:4px solid ${A};`, tab(`<tr>
<td valign="middle" bgcolor="${B}" style="background-color:${B};">${marque}</td>
<td align="right" valign="middle" bgcolor="${B}" style="background-color:${B};${fT}font-size:22px;line-height:26px;font-weight:800;color:${A};">${esc(agent)}</td></tr>
<tr><td colspan="2" bgcolor="${B}" style="background-color:${B};padding-top:6px;${fX}font-size:13px;line-height:18px;color:#D3D8E2;">${esc(I.sous_titre || "Veille")} · <strong style="color:#FFFFFF;">${esc(dateCap)}</strong>${d.periode ? ` · ${esc(d.periode.charAt(0).toLowerCase() + d.periode.slice(1))}` : ""}</td></tr>`), "head")}</tr>
<tr>${cell("#FFFFFF", "padding:18px 22px 6px 22px;", tab(`
<tr><td style="${fX}font-size:16px;line-height:22px;color:${T};padding:0 0 12px 0;">Bonjour${d.prenom ? " " + esc(d.prenom) : ""},</td></tr>
${vueEnsemble}${essentiel}${decisions}${suivisBloc}${agendaBloc}${tendancesBloc}${sommaire}${corps}${dossiersBloc}${recap}
${d.chiffres_test ? `<tr><td style="padding:0 0 16px 0;">${tab(`<tr>${cell("#F7F8FA", `border-radius:8px;padding:10px 14px;${fX}font-size:12px;line-height:18px;color:#6B7486;`, `<strong>Chiffres du test&nbsp;:</strong> ${esc(d.chiffres_test)}`)}</tr>`)}</td></tr>` : ""}`), "pad")}</tr>
<tr>${cell(B, `padding:16px 22px;${fX}font-size:12px;line-height:18px;color:#C9CED9;`,
`<strong style="color:#FFFFFF;">${esc(agent)}</strong> · veille automatisée pour ${esc(d.entreprise)} à partir de sources publiques. Vérifiez l'article avant toute décision.${articles.some((a) => a.lien_utile) ? `<br>Vos clics « Utile » et « Hors sujet » affinent les prochaines éditions.` : ""}${articles.some((a) => a.lien_lire) ? `<br>Pour adapter ce bulletin à vos centres d'intérêt, ${esc(agent)} note les articles que vous ouvrez&nbsp;; ces données ne servent qu'à votre veille.` : ""}${d.contact ? `<br>Une remarque&nbsp;? <a href="mailto:${esc(d.contact)}" style="color:${A};">${esc(d.contact)}</a>` : ""}`, "pad")}</tr>
</table></td></tr></table></body></html>`.replace(/\n\s*/g, "\n");

  // Version texte
  const L: string[] = [`${agent} · ${I.sous_titre || "Veille"} — ${d.entreprise}`, d.dateLongue + (d.periode ? ` · ${d.periode.charAt(0).toLowerCase() + d.periode.slice(1)}` : ""), "", `Bonjour${d.prenom ? " " + d.prenom : ""},`, ""];
  if (d.essentiel.length) {
    L.push("L'ESSENTIEL DU JOUR");
    d.essentiel.forEach((p, i) => {
      L.push(`${i + 1}. ${p.change && p.impact ? `[${impactDe(p.impact)[2]}] ` : ""}${p.sujet ? p.sujet + " : " : ""}${p.texte}${p.source ? ` (${p.source})` : ""}`);
      if (p.change) L.push(`   Ce que ça change : ${p.change}`);
    });
    L.push("");
  }
  if (d.decisions?.length) { L.push("DÉCISIONS ATTENDUES"); d.decisions.forEach((x, i) => L.push(`${i + 1}. ${x.titre}${x.responsable ? ` — ${x.responsable}` : ""}${x.echeance ? ` — ${x.echeance}` : ""}`)); L.push(""); }
  if (suivis.length) { L.push("ÇA AVANCE"); suivis.forEach((x) => L.push(`- ${x.dossier} : ${x.fait}${x.source || x.date ? ` (${[x.source, x.date].filter(Boolean).join(", ")})` : ""}${(x.lien ?? x.url) ? " " + (x.lien ?? x.url) : ""}`)); L.push(""); }
  if (d.agenda?.length) { L.push("ÉCHÉANCES (7 JOURS)"); d.agenda.forEach((x) => L.push(`- ${x.quand} : ${x.libelle}${x.attente ? " (résultat pas encore connu)" : ""} — ${x.dossier}`)); L.push(""); }
  if (d.tendances?.length) { L.push("TENDANCES ÉMERGENTES"); d.tendances.forEach((x) => { L.push(`- ${x.nom} (${x.type}) : ${x.constat}.${x.analyse ? " " + x.analyse : ""}${x.villes ? ` Villes où vous êtes présent citées : ${x.villes}.` : ""}`); x.articles.forEach((a) => L.push(`  ${a.titre}${a.url ? " — " + a.url : ""}`)); }); L.push(""); }
  for (const th of themes) {
    L.push(th.toUpperCase(), "");
    for (const a of principaux.filter((x) => x.theme === th)) {
      L.push(`[${impactDe(a.impact_type)[2]}${a.impact_niveau ? " · " + a.impact_niveau : ""}] ${a.titre}`);
      if (a.source || a.date) L.push([a.source, a.date].filter(Boolean).join(" · "));
      if (a.url) L.push(a.lien_lire ?? a.url);
      if (a.resume) L.push(a.resume);
      if (a.pour_entreprise && !enTete(a)) L.push(`Enjeu pour ${d.entreprise} : ${a.pour_entreprise}`);
      if (a.action && !decide(a)) L.push(`À faire : ${a.action}`);
      if (a.lien_utile) L.push(`Utile : ${a.lien_utile}`, `Hors sujet : ${a.lien_hors_sujet}`);
      L.push("");
    }
  }
  if (panorama.length) {
    L.push("PANORAMA DU SECTEUR", `Pour information : l'actualité du jour hors de votre périmètre (${role}), sans action attendue de votre part.`, "");
    for (const a of panorama) {
      L.push(`[${impactDe(a.impact_type)[2]}${a.impact_niveau ? " · " + a.impact_niveau : ""}] ${a.titre}`);
      const m = [a.theme, a.source, a.date].filter(Boolean).join(" · "); if (m) L.push(m);
      if (a.url) L.push(a.lien_lire ?? a.url);
      if (a.resume) L.push(a.resume);
      if (a.lien_utile) L.push(`Utile : ${a.lien_utile}`, `Hors sujet : ${a.lien_hors_sujet}`);
      L.push("");
    }
  }
  if (!articles.length) L.push(d.rien_de_nouveau || "Rien de notable sur vos thèmes pour cette période.", "");
  if (rc?.tendances?.length) { L.push("LA SEMAINE EN BREF — Tendances"); rc.tendances.forEach((t) => L.push("- " + t)); L.push(""); }
  if (rc?.echeances?.length) { L.push("Échéances à venir"); rc.echeances.forEach((t) => L.push("- " + t)); L.push(""); }
  if (d.chiffres_test) L.push("Chiffres du test : " + d.chiffres_test, "");
  if (articles.some((a) => a.lien_lire)) L.push(`Pour adapter ce bulletin à vos centres d'intérêt, ${agent} note les articles que vous ouvrez ; ces données ne servent qu'à votre veille.`);
  L.push(`${agent} · veille automatisée pour ${d.entreprise}${d.contact ? " — remarques : " + d.contact : ""}`);

  return { html, texte: L.join("\n"), objet };
}
