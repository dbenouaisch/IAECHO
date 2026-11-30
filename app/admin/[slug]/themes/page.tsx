import Link from "next/link";
import { tenantBySlug, working } from "@/lib/config";
import { AUTO, motsAuto } from "@/lib/references";
import { statsThemes } from "@/lib/stats";
import { estNouveau, vue } from "@/lib/themes";
import { deleteRecherche, deleteTheme, saveRecherche, saveTheme, toggleRecherche, toggleTheme } from "../../actions";

const fmtJ = (d: string) => new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short" });

export const dynamic = "force-dynamic";

export default async function Themes({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ id?: string; r?: string; t?: string }> }) {
  const { slug } = await params;
  const { id, r: rid, t: tid } = await searchParams;
  const t = (await tenantBySlug(slug))!;
  const { v } = await working(t.id);
  const cfg = v?.data ?? {};
  const st = await statsThemes(t.id, cfg);
  const { themes, sources } = vue(cfg);
  const base = `/admin/${slug}/themes`;
  const nbRecherches = themes.reduce((n, x) => n + x.recherches.length, 0);

  // Contrôles : un même mot-clé dans deux recherches, un thème que rien n'alimente.
  // Un mot du métier présent dans plusieurs recherches n'est pas un problème tant que leurs précisions les distinguent
  // (« audioprothèse » + « décret » ≠ « audioprothèse » + « recrutement »). On ne signale que les recherches qui
  // risquent de ramener les mêmes pages : l'une n'a aucune précision, ou elles partagent une précision.
  type R = (typeof themes)[number]["recherches"][number];
  const compte = new Map<string, R[]>();
  for (const th of themes) for (const r of th.recherches) for (const m of r.mots_cles) { const k = m.trim().toLowerCase(); if (!(compte.get(k) ?? []).includes(r)) compte.set(k, [...(compte.get(k) ?? []), r]); }
  const precs = (r: R) => new Set(r.precision.map((p) => p.trim().toLowerCase()).filter(Boolean));
  const seRecouvrent = (a: R, b: R) => { const pa = precs(a), pb = precs(b); return !pa.size || !pb.size || [...pa].some((p) => pb.has(p)); };
  // Regroupe les mots-clés partagés par paire de recherches : une ligne par paire, pas une par mot.
  const themeDe = new Map<R, string>();
  for (const th of themes) for (const r of th.recherches) themeDe.set(r, th.id);
  const paires = new Map<string, { a: R; b: R; mots: string[] }>();
  for (const [k, l] of compte) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const [a, b] = [l[i], l[j]];
    if (!seRecouvrent(a, b)) continue;
    const cle = [a.id, b.id].sort().join("|");
    const mot = a.mots_cles.find((m) => m.trim().toLowerCase() === k) ?? k;
    const pr = paires.get(cle) ?? { a, b, mots: [] };
    if (!pr.mots.includes(mot)) pr.mots.push(mot);
    paires.set(cle, pr);
  }
  const partages = [...paires.values()].sort((x, y) => y.mots.length - x.mots.length);
  // La recherche à corriger en premier : celle qui n'a pas de précision (sinon la seconde).
  const aCorriger = (x: { a: R; b: R }) => (!x.a.precision.length ? x.a : x.b);
  const sansRien = sources.length === 0 ? themes.filter((x) => x.actif && !x.recherches.some((r) => r.actif && (r.mots_cles.length || r.auto))) : [];

  const editTheme = id === "nouveau" ? { id: "", nom: "", actif: true, priorite: "normale" as const, fenetre_jours: 0 } : themes.find((x) => x.id === id) ?? null;
  const themeDeR = themes.find((x) => x.id === tid) ?? themes.find((x) => x.recherches.some((r) => r.id === rid)) ?? null;
  const editR = rid === "nouvelle" && themeDeR ? { id: "", nom: "", actif: true, priorite: themeDeR.priorite, mots_cles: [], precision: [], exclure: [], auto: "" } : themeDeR?.recherches.find((r) => r.id === rid) ?? null;

  return (
    <>
      <div className="row between"><h1>Thèmes et recherches</h1><Link className="btn p" href={`${base}?id=nouveau`}>+ Ajouter un thème</Link></div>
      <p className="muted" style={{ margin: 0 }}>Un <strong>thème</strong> est une section du mail. Une <strong>recherche</strong> est ce qu&apos;Echo cherche sur le web pour l&apos;alimenter. {themes.filter((x) => x.actif).length} thème{themes.filter((x) => x.actif).length > 1 ? "s" : ""}, {nbRecherches} recherche{nbRecherches > 1 ? "s" : ""}.</p>
      {!estNouveau(cfg) && themes.length > 0 && <section className="banner">Cette configuration utilise l&apos;ancien format (un thème = ses mots-clés et ses flux). Elle est affichée dans le nouveau ; elle y passera au premier enregistrement, sans rien perdre.</section>}

      {(st.illisibles.size > 0 || partages.length > 0 || sansRien.length > 0) && (() => {
        const n = (st.illisibles.size > 0 ? 1 : 0) + sansRien.length + partages.length;
        return (
          <details className="averif" open={n <= 2}>
            <summary>
              <span className="averif-ico" aria-hidden="true">!</span>
              <span className="averif-t"><strong>{n} point{n > 1 ? "s" : ""} à vérifier</strong>{partages.length > 0 && <span className="muted"> · sans effet sur le contenu du mail, mais du budget de recherche gaspillé</span>}</span>
              <svg className="averif-chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
            </summary>
            <ul className="averif-l">
              {partages.map((x) => {
                const r = aCorriger(x);
                return (
                  <li key={`${x.a.id}|${x.b.id}`}>
                    <div className="averif-c">
                      <div><strong>{x.a.nom}</strong> <span className="muted">et</span> <strong>{x.b.nom}</strong> <span className="muted">partagent {x.mots.length} mot{x.mots.length > 1 ? "s" : ""}-clé{x.mots.length > 1 ? "s" : ""} sans précision qui les distingue</span></div>
                      <div className="chips">{x.mots.map((m) => <span key={m}>{m}</span>)}</div>
                    </div>
                    <Link className="btn s" href={`${base}?t=${themeDe.get(r)}&r=${r.id}`}>Corriger « {r.nom} »</Link>
                  </li>
                );
              })}
              {sansRien.map((x) => (
                <li key={x.id}><div className="averif-c"><div><strong>{x.nom}</strong> <span className="muted">n&apos;a ni recherche active ni source : rien ne sera collecté.</span></div></div><Link className="btn s" href={`${base}?t=${x.id}&r=nouvelle`}>Ajouter une recherche</Link></li>
              ))}
              {st.illisibles.size > 0 && (
                <li><div className="averif-c"><div><strong>{st.illisibles.size} flux illisible{st.illisibles.size > 1 ? "s" : ""}</strong> <span className="muted">au dernier passage</span></div><div className="chips">{[...st.illisibles].map((f) => <span key={f}>{f}</span>)}</div></div><Link className="btn s" href={`/admin/${slug}/sources`}>Voir les sources</Link></li>
              )}
            </ul>
            {partages.length > 0 && <p className="averif-n muted">Une recherche sans précision ramène les mêmes pages que toute autre qui partage ses mots-clés. Retirez le mot de l&apos;une, ou donnez-lui des précisions. Les doublons ne passent de toute façon jamais dans le mail.</p>}
          </details>
        );
      })()}

      {editTheme && (
        <form action={saveTheme} className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={editTheme.id} />
          <div className="row between"><h2>{editTheme.id ? `Modifier le thème : ${editTheme.nom}` : "Nouveau thème"}</h2><Link href={base}>Fermer</Link></div>
          <div className="grid">
            <div><label htmlFor="nom">Nom affiché dans le mail</label><input id="nom" name="nom" type="text" required defaultValue={editTheme.nom} /><div className="hint">Titre de la section dans le bulletin. Court et parlant pour le lecteur.</div></div>
            <div><label htmlFor="priorite">Priorité</label><select id="priorite" name="priorite" defaultValue={editTheme.priorite}><option value="haute">Haute</option><option value="normale">Normale</option></select><div className="hint">Haute : placé en premier dans le mail.</div></div>
            <div><label htmlFor="fenetre_jours">Nouveauté</label><select id="fenetre_jours" name="fenetre_jours" defaultValue={String(editTheme.fenetre_jours || 0)}><option value="0">Fraîcheur habituelle</option><option value="7">Jamais vu, moins de 7 jours</option><option value="14">Jamais vu, moins de 14 jours</option><option value="30">Jamais vu, moins de 30 jours</option></select><div className="hint">« Jamais vu » : pour les sujets que la presse relaie tard (textes officiels, rapports). Un contenu qu&apos;Echo n&apos;a encore jamais rencontré compte comme nouveau.</div></div>
          </div>
          <label className="check"><input type="checkbox" name="actif" defaultChecked={editTheme.actif !== false} /> Thème actif</label>
          <div className="row savebar"><button className="btn p" type="submit">Enregistrer dans le brouillon</button></div>
        </form>
      )}
      {editTheme?.id && <form action={deleteTheme} className="row"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={editTheme.id} /><button className="btn s d" type="submit">Supprimer ce thème et ses recherches</button></form>}

      {editR && themeDeR && (
        <form action={saveRecherche} className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={editR.id} />
          <div className="row between"><h2>{editR.id ? `Modifier la recherche : ${editR.nom}` : "Nouvelle recherche"}</h2><Link href={base}>Fermer</Link></div>
          <div className="grid">
            <div><label htmlFor="r_nom">Nom de la recherche</label><input id="r_nom" name="nom" type="text" required defaultValue={editR.nom} /><div className="hint">Pour vous y retrouver ; le lecteur ne le voit pas.</div></div>
            <div><label htmlFor="r_theme">Alimente le thème</label><select id="r_theme" name="theme" defaultValue={themeDeR.id}>{themes.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select><div className="hint">Ses résultats paraissent dans cette section du mail.</div></div>
          </div>
          <div className="grid">
            <div><label htmlFor="r_priorite">Priorité</label><select id="r_priorite" name="priorite" defaultValue={editR.priorite}><option value="haute">Haute</option><option value="normale">Normale</option></select><div className="hint">Haute : passe en premier dans le budget de recherches web.</div></div>
            <div><label htmlFor="auto">Compléter automatiquement avec</label><select id="auto" name="auto" defaultValue={editR.auto ?? ""}><option value="">Rien : mots-clés saisis ci-dessous seulement</option>{Object.entries(AUTO).map(([k, lib]) => <option key={k} value={k}>{lib} du dossier d&apos;entreprise</option>)}</select>
              <div className="hint">{editR.auto && motsAuto(editR, cfg).length ? <>Ajoutés automatiquement ({motsAuto(editR, cfg).length}) : {motsAuto(editR, cfg).join(", ")}. Pour les changer, modifiez le <Link href={`/admin/${slug}/entreprise`}>dossier d&apos;entreprise</Link>.</> : <>La liste se saisit une seule fois, dans le dossier d&apos;entreprise.</>}</div></div>
          </div>
          <label className="check"><input type="checkbox" name="actif" defaultChecked={editR.actif !== false} /> Recherche active</label>
          <div><label htmlFor="mots_cles">Mots-clés (séparés par des virgules)</label><textarea id="mots_cles" name="mots_cles" defaultValue={editR.mots_cles.join(", ")} style={{ minHeight: 70 }} /><div className="hint">Ce qu&apos;Echo cherche sur le web : 3 à 8 mots ou expressions.</div></div>
          <div><label htmlFor="precision">Précisions (facultatif)</label><textarea id="precision" name="precision" defaultValue={editR.precision.join(", ")} style={{ minHeight: 60 }} /><div className="hint">Au moins une doit apparaître dans l&apos;article : resserre la recherche.</div></div>
          <div><label htmlFor="exclure">Mots à exclure</label><textarea id="exclure" name="exclure" defaultValue={editR.exclure.join(", ")} style={{ minHeight: 60 }} /><div className="hint">Un résultat qui contient l&apos;un de ces mots est écarté. Utile contre les homonymes.</div></div>
          <div className="row savebar"><button className="btn p" type="submit">Enregistrer dans le brouillon</button></div>
        </form>
      )}
      {editR?.id && <form action={deleteRecherche} className="row"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={editR.id} /><button className="btn s d" type="submit">Supprimer cette recherche</button></form>}

      {themes.map((x) => {
        const e = st.envoyes.get(x.nom); const a = st.avis.get(x.nom);
        const tx = a && a.u + a.h ? Math.round((100 * a.u) / (a.u + a.h)) : null;
        return (
          <section key={x.id} id={`th-${x.id}`} className={`card theme${x.actif ? "" : " off"}`}>
            <header className="theme-h">
              <form action={toggleTheme}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={x.id} /><button className={`switch${x.actif ? " on" : ""}`} type="submit" role="switch" aria-checked={x.actif} aria-label={`${x.nom} : ${x.actif ? "actif" : "inactif"}`}><span className="knob" /></button></form>
              <div className="theme-t"><h2>{x.nom}</h2>
                <div className="muted">{x.recherches.length} recherche{x.recherches.length > 1 ? "s" : ""} · {e ? <><strong>{e.n}</strong> article{e.n > 1 ? "s" : ""} en 30 j, dernier {fmtJ(e.dernier)}</> : "aucun article en 30 j"}</div></div>
              <div className="row" style={{ gap: 6 }}>
                <span className={`tag ${x.priorite === "haute" ? "warn" : ""}`}>{x.priorite === "haute" ? "Priorité haute" : "Priorité normale"}</span>
                {tx !== null && <span className={`tag ${tx >= 70 ? "ok" : tx >= 40 ? "warn" : "ko"}`} title={`${a!.u} utile(s), ${a!.h} hors sujet`}>{tx} % utile</span>}
                <Link className="btn s" href={`${base}?id=${x.id}`}>Modifier</Link>
              </div>
            </header>
            <ul className="rech">
              {x.recherches.map((r) => (
                <li key={r.id} className={r.actif ? "" : "off"}>
                  <form action={toggleRecherche}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={r.id} /><button className={`switch sm${r.actif ? " on" : ""}`} type="submit" role="switch" aria-checked={r.actif} aria-label={`${r.nom} : ${r.actif ? "active" : "inactive"}`}><span className="knob" /></button></form>
                  <div className="rech-c">
                    <div className="rech-n"><strong>{r.nom}</strong>{r.priorite === "haute" && x.priorite !== "haute" && <span className="tag warn">haute</span>}</div>
                    <div className="chips">{r.auto && <span className="auto">+ {AUTO[r.auto] ?? r.auto} ({motsAuto(r, cfg).length})</span>}{r.mots_cles.slice(0, 8).map((m) => <span key={m}>{m}</span>)}{r.mots_cles.length > 8 && <span>+{r.mots_cles.length - 8}</span>}{!r.mots_cles.length && !r.auto && <span className="tag ko">aucun mot-clé</span>}</div>
                    {(r.precision.length > 0 || r.exclure.length > 0) && <div className="muted rech-d">{r.precision.length > 0 && <>Précisions : {r.precision.join(", ")}. </>}{r.exclure.length > 0 && <>Exclut : {r.exclure.join(", ")}.</>}</div>}
                  </div>
                  <Link className="btn s" href={`${base}?t=${x.id}&r=${r.id}`}>Modifier</Link>
                </li>
              ))}
              {!x.recherches.length && <li className="rech-vide muted">Aucune recherche web : ce thème est alimenté par les sources.</li>}
            </ul>
            <div><Link className="btn s" href={`${base}?t=${x.id}&r=nouvelle`}>+ Ajouter une recherche</Link></div>
          </section>
        );
      })}
      {!themes.length && <div className="empty"><div className="empty-ico" aria-hidden="true">🗂️</div><strong>Aucun thème</strong><span>Créez votre premier thème : ce sera une section du mail.</span></div>}

      <p className="muted" style={{ margin: 0 }}>Les flux RSS lus chaque matin et les organismes à surveiller sont dans <Link href={`/admin/${slug}/sources`}>Sources et organismes</Link>.</p>
    </>
  );
}
