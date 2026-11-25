import Link from "next/link";
import { tenantBySlug, working } from "@/lib/config";
import { AUTO, motsAuto } from "@/lib/references";
import { statsThemes } from "@/lib/stats";
import { estNouveau, vue } from "@/lib/themes";
import TableauEditable from "../../TableauEditable";
import { deleteRecherche, deleteTheme, saveRecherche, saveSources, saveTheme, toggleRecherche, toggleTheme } from "../../actions";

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
  const compte = new Map<string, string[]>();
  for (const th of themes) for (const r of th.recherches) for (const m of r.mots_cles) { const k = m.trim().toLowerCase(); compte.set(k, [...(compte.get(k) ?? []), r.nom]); }
  const partages = [...compte.entries()].filter(([, l]) => new Set(l).size > 1);
  const sansRien = sources.length === 0 ? themes.filter((x) => x.actif && !x.recherches.some((r) => r.actif && (r.mots_cles.length || r.auto))) : [];

  const editTheme = id === "nouveau" ? { id: "", nom: "", actif: true, priorite: "normale" as const, fenetre_jours: 0 } : themes.find((x) => x.id === id) ?? null;
  const themeDeR = themes.find((x) => x.id === tid) ?? themes.find((x) => x.recherches.some((r) => r.id === rid)) ?? null;
  const editR = rid === "nouvelle" && themeDeR ? { id: "", nom: "", actif: true, priorite: themeDeR.priorite, mots_cles: [], precision: [], exclure: [], auto: "" } : themeDeR?.recherches.find((r) => r.id === rid) ?? null;

  return (
    <>
      <div className="row between"><h1>Thèmes et sources</h1><Link className="btn p" href={`${base}?id=nouveau`}>+ Ajouter un thème</Link></div>
      <p className="muted" style={{ margin: 0 }}>Un <strong>thème</strong> est une section du mail. Une <strong>recherche</strong> est ce qu&apos;Echo cherche sur le web pour l&apos;alimenter. Les <strong>sources</strong> sont les flux lus chaque matin : Echo range chaque article dans le thème qui lui correspond. {themes.filter((x) => x.actif).length} thème{themes.filter((x) => x.actif).length > 1 ? "s" : ""}, {nbRecherches} recherche{nbRecherches > 1 ? "s" : ""}, {sources.length} source{sources.length > 1 ? "s" : ""}.</p>
      {!estNouveau(cfg) && themes.length > 0 && <section className="banner">Cette configuration utilise l&apos;ancien format (un thème = ses mots-clés et ses flux). Elle est affichée dans le nouveau ; elle y passera au premier enregistrement, sans rien perdre.</section>}

      {(st.illisibles.size > 0 || partages.length > 0 || sansRien.length > 0) && (
        <section className="card" style={{ borderLeft: "4px solid var(--warn)" }}>
          <h2 style={{ margin: 0 }}>À vérifier</h2>
          <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 14, lineHeight: 1.6 }}>
            {st.illisibles.size > 0 && <li><strong>{st.illisibles.size} flux illisible{st.illisibles.size > 1 ? "s" : ""}</strong> au dernier passage : {[...st.illisibles].join(", ")}. Vérifiez l&apos;adresse ou remplacez la source.</li>}
            {sansRien.map((x) => <li key={x.id}><strong>{x.nom}</strong> n&apos;a ni recherche active ni source : rien ne sera collecté.</li>)}
            {partages.slice(0, 5).map(([m, l]) => <li key={m}>Le mot-clé <strong>« {m} »</strong> est dans les recherches {[...new Set(l)].join(" et ")} : les mêmes pages peuvent revenir deux fois.</li>)}
          </ul>
        </section>
      )}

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
              <form action={toggleTheme}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={x.id} /><button className={`switch${x.actif ? " on" : ""}`} type="submit" role="switch" aria-checked={x.actif} aria-label={`${x.nom} : ${x.actif ? "actif" : "inactif"}`}><span /></button></form>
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
                  <form action={toggleRecherche}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={r.id} /><button className={`switch sm${r.actif ? " on" : ""}`} type="submit" role="switch" aria-checked={r.actif} aria-label={`${r.nom} : ${r.actif ? "active" : "inactive"}`}><span /></button></form>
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

      <form action={saveSources} className="card sec" id="sources">
        <input type="hidden" name="slug" value={slug} />
        <header className="sec-h"><span className="sec-ico" aria-hidden="true">📡</span><div>
          <h2>Sources lues chaque matin<span className={`compte${sources.length ? "" : " vide"}`}>{sources.length}</span></h2>
          <p className="muted">Flux RSS de la presse et des sites officiels : datés, plus fiables que la recherche web. « Tout garder » pour une source de votre métier ; « Pertinent seulement » pour une source généraliste, dont Echo ne garde que ce qui se rapporte à une recherche.</p>
        </div></header>
        <TableauEditable name="sources" libelleLigne="source" colonnes={[
          { cle: "url", libelle: "Adresse du flux", requis: true, largeur: "36%", placeholder: "https://site.fr/feed/" },
          { cle: "nom", libelle: "Nom", largeur: "18%", placeholder: "Nom du média", demi: true },
          { cle: "filtre", libelle: "Filtre", largeur: "170px", placeholder: "Tout garder", options: ["Tout garder", "Pertinent seulement"], demi: true },
          { cle: "fenetre", libelle: "Nouveauté", largeur: "150px", placeholder: "Habituelle", options: ["Habituelle", "Jamais vu (14 jours)"], demi: true },
          { cle: "exclure", libelle: "Mots à exclure", placeholder: "séparés par des virgules" },
          { cle: "actif", libelle: "Active", largeur: "90px", placeholder: "Oui", options: ["Oui", "Non"] },
        ]} initial={sources.map((s) => ({ url: s.url, nom: s.nom, filtre: s.filtre === "pertinent" ? "Pertinent seulement" : "Tout garder", fenetre: s.fenetre_jours ? "Jamais vu (14 jours)" : "Habituelle", exclure: s.exclure.join(", "), actif: s.actif ? "Oui" : "Non" }))} />
        <div className="row"><button className="btn p" type="submit">Enregistrer les sources dans le brouillon</button></div>
      </form>
    </>
  );
}
