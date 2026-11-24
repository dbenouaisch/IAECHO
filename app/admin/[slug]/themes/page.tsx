import Link from "next/link";
import { type Cfg, tenantBySlug, working } from "@/lib/config";
import { AUTO, motsAuto } from "@/lib/references";
import { statsThemes } from "@/lib/stats";
import { deleteTheme, saveTheme, toggleTheme } from "../../actions";

const fmtJ = (d: string) => new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short" });

export const dynamic = "force-dynamic";

export default async function Themes({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ id?: string }> }) {
  const { slug } = await params;
  const { id } = await searchParams;
  const t = (await tenantBySlug(slug))!;
  const [{ v }, st] = await Promise.all([working(t.id), statsThemes(t.id)]);
  const themes: Cfg[] = v?.data?.themes ?? [];
  // Mots-clés présents dans plusieurs thèmes : source de doublons entre sections du mail.
  const compteMots = new Map<string, string[]>();
  for (const th of themes) for (const m of (th.mots_cles ?? []) as string[]) { const k = m.trim().toLowerCase(); compteMots.set(k, [...(compteMots.get(k) ?? []), th.nom]); }
  const partages = [...compteMots.entries()].filter(([, l]) => new Set(l).size > 1);
  const sansCollecte = themes.filter((x) => x.actif !== false && !(x.sources_rss?.length) && !(x.mots_cles?.length) && !x.auto);
  const edit: Cfg | null = id === "nouveau" ? { id: "", nom: "", actif: true, priorite: "normale", mots_cles: [], precision: [], exclure: [], sources_rss: [] } : themes.find((x) => x.id === id) ?? null;
  const base = `/admin/${slug}/themes`;
  return (
    <>
      <div className="row between"><h1>Thèmes et sources</h1><Link className="btn p" href={`${base}?id=nouveau`}>+ Ajouter un thème</Link></div>
      <p className="muted" style={{ margin: 0 }}>{themes.filter((x) => x.actif).length} thèmes actifs sur {themes.length}. Un thème avec flux RSS ne lit que ces flux ; sinon Echo cherche sur le web avec les mots-clés. Les colonnes « 30 j » et « Retours » indiquent ce que chaque thème produit réellement.</p>
      {(st.illisibles.size > 0 || partages.length > 0 || sansCollecte.length > 0) && (
        <section className="card" style={{ borderLeft: "4px solid var(--warn)" }}>
          <h2 style={{ margin: 0 }}>À vérifier</h2>
          <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 14, lineHeight: 1.6 }}>
            {st.illisibles.size > 0 && <li><strong>{st.illisibles.size} flux illisible{st.illisibles.size > 1 ? "s" : ""}</strong> au dernier passage : {[...st.illisibles].join(", ")}. Vérifiez l&apos;adresse ou remplacez la source.</li>}
            {sansCollecte.map((x) => <li key={x.id}><strong>{x.nom}</strong> n&apos;a ni flux RSS ni mot-clé : rien ne sera collecté.</li>)}
            {partages.slice(0, 5).map(([m, l]) => <li key={m}>Le mot-clé <strong>« {m} »</strong> est dans {[...new Set(l)].join(" et ")} : un même article peut apparaître deux fois.</li>)}
          </ul>
        </section>
      )}

      {edit && (
        <form action={saveTheme} className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={edit.id} />
          <div className="row between"><h2>{edit.id ? `Modifier : ${edit.nom}` : "Nouveau thème"}</h2><Link href={base}>Fermer</Link></div>
          <div className="grid">
            <div><label htmlFor="nom">Nom affiché dans le mail</label><input id="nom" name="nom" type="text" required defaultValue={edit.nom} /><div className="hint">Titre de la section dans le bulletin. Court et parlant pour le lecteur.</div></div>
            <div><label htmlFor="priorite">Priorité</label><select id="priorite" name="priorite" defaultValue={edit.priorite}><option value="haute">Haute</option><option value="normale">Normale</option></select><div className="hint">Haute : traité en premier dans le mail et dans le budget de recherche web.</div></div>
          </div>
          <label className="check"><input type="checkbox" name="actif" defaultChecked={edit.actif !== false} /> Thème actif</label>
          <div><label htmlFor="auto">Compléter automatiquement avec</label><select id="auto" name="auto" defaultValue={edit.auto ?? ""}><option value="">Rien : mots-clés saisis ci-dessous seulement</option>{Object.entries(AUTO).map(([k, lib]) => <option key={k} value={k}>{lib} du dossier d&apos;entreprise</option>)}</select>
            <div className="hint">{edit.auto && motsAuto(edit, v?.data ?? {}).length ? <>Ajoutés automatiquement ({motsAuto(edit, v?.data ?? {}).length}) : {motsAuto(edit, v?.data ?? {}).join(", ")}. Pour les changer, modifiez le <Link href={`/admin/${slug}/entreprise`}>dossier d&apos;entreprise</Link>.</> : <>La liste se saisit une seule fois, dans le dossier d&apos;entreprise ; le thème la suit sans rien retaper.</>}</div></div>
          <div><label htmlFor="mots_cles">Mots-clés (séparés par des virgules)</label><textarea id="mots_cles" name="mots_cles" defaultValue={(edit.mots_cles ?? []).join(", ")} style={{ minHeight: 70 }} /><div className="hint">Ce qu&apos;Echo cherche sur le web quand il n&apos;y a pas de flux : 3 à 8 mots ou expressions. Exemple : « nom du produit, nom du métier, nom de la réglementation ».</div></div>
          <div><label htmlFor="precision">Précisions (facultatif)</label><textarea id="precision" name="precision" defaultValue={(edit.precision ?? []).join(", ")} style={{ minHeight: 60 }} /><div className="hint">Au moins une doit apparaître dans l&apos;article : resserre le thème. Exemple : « remboursement, 100 % Santé, décret ».</div></div>
          <div><label htmlFor="exclure">Mots à exclure</label><textarea id="exclure" name="exclure" defaultValue={(edit.exclure ?? []).join(", ")} style={{ minHeight: 60 }} /><div className="hint">Un article qui contient l&apos;un de ces mots est écarté. Utile contre les homonymes (« audition » au théâtre) et la publicité.</div></div>
          <div><label htmlFor="sources_rss">Flux RSS (un par ligne, facultatif)</label><textarea id="sources_rss" name="sources_rss" defaultValue={(edit.sources_rss ?? []).join("\n")} style={{ minHeight: 70 }} /><div className="hint">Si renseigné, Echo lit uniquement ces flux pour ce thème, avec les dates exactes : plus fiable que la recherche web. L&apos;adresse se termine souvent par /feed/ ou .xml.</div></div>
          <div className="row savebar"><button className="btn p" type="submit">Enregistrer dans le brouillon</button></div>
        </form>
      )}
      {edit?.id && (
        <form action={deleteTheme} className="row"><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={edit.id} /><button className="btn s d" type="submit">Supprimer ce thème</button></form>
      )}

      <section className="card"><div className="scroll"><table className="cards">
        <thead><tr><th>Actif</th><th>Thème</th><th>Collecte</th><th>Priorité</th><th>30 j</th><th>Retours</th><th>Mots-clés</th><th></th></tr></thead>
        <tbody>{themes.map((x) => (
          <tr key={x.id}>
            <td data-label="Actif" data-switch=""><form action={toggleTheme}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={x.id} /><button className={`switch${x.actif ? " on" : ""}`} type="submit" role="switch" aria-checked={x.actif} aria-label={`${x.nom} : ${x.actif ? "actif, toucher pour désactiver" : "désactivé, toucher pour activer"}`}><span className="knob" /></button></form></td>
            <td data-label="Thème" data-titre=""><strong>{x.nom}</strong></td>
            <td data-label="Collecte" data-wide="" className="muted">{x.sources_rss?.length ? <>{x.sources_rss.length} flux RSS{(x.sources_rss as string[]).some((u) => st.illisibles.has(u)) && <span className="tag ko" style={{ marginLeft: 6 }}>flux illisible</span>}</> : (x.mots_cles?.length || x.auto) ? "Recherche web" : <span className="tag ko">aucune source</span>}</td>
            <td data-label="Priorité" data-badge=""><span className={`tag ${x.priorite === "haute" ? "warn" : ""}`}>{x.priorite === "haute" ? "Haute" : "Normale"}</span></td>
            <td data-label="30 j">{(() => { const e = st.envoyes.get(x.nom); return e ? <><strong>{e.n}</strong> <span className="muted" style={{ fontSize: 12 }}>dernier {fmtJ(e.dernier)}</span></> : <span className="muted">0</span>; })()}</td>
            <td data-label="Retours">{(() => { const a = st.avis.get(x.nom); if (!a || !(a.u + a.h)) return <span className="muted">—</span>; const tx = Math.round((100 * a.u) / (a.u + a.h)); return <span className={`tag ${tx >= 70 ? "ok" : tx >= 40 ? "warn" : "ko"}`} title={`${a.u} utile(s), ${a.h} hors sujet`}>{tx} % utile</span>; })()}</td>
            <td data-label="Mots-clés" data-wide="" className="chips">{x.auto && <span className="auto">+ {AUTO[x.auto] ?? x.auto} ({motsAuto(x, v?.data ?? {}).length})</span>}{(x.mots_cles ?? []).slice(0, 6).map((m: string) => <span key={m}>{m}</span>)}{(x.mots_cles ?? []).length > 6 && <span>+{x.mots_cles.length - 6}</span>}</td>
            <td data-label="" data-actions=""><Link className="btn s" href={`${base}?id=${x.id}`}>Modifier</Link></td>
          </tr>
        ))}</tbody>
      </table></div></section>
    </>
  );
}
