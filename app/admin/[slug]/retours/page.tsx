import Link from "next/link";
import { CONVERGENCE, preferences, recents, statsParTheme } from "@/lib/avis";
import { type Cfg, tenantBySlug, working } from "@/lib/config";
import { regrouper } from "@/lib/themes";
import { modifierAvis, setPriorite, supprimerAvis, supprimerAvisLecteur, toggleTheme } from "../../actions";

export const dynamic = "force-dynamic";

const fmt = (d: string) => new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });
/** Seuils d'une suggestion : au moins 3 avis « hors sujet » et au moins la moitié des avis du thème. */
const MIN_HS = 3;

export default async function Retours({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ jours?: string; tri?: string; sens?: string }> }) {
  const { slug } = await params;
  const jours = [7, 30, 90].includes(Number((await searchParams).jours)) ? Number((await searchParams).jours) : 30;
  const t = (await tenantBySlug(slug))!;
  const [stats0, derniers, { v }, pref] = await Promise.all([statsParTheme(t.id, jours), recents(t.id, jours, 80), working(t.id), preferences(t.id, jours)]);
  const stats = regrouper(stats0, v?.data ?? {}, "theme", ["utile", "hors_sujet"]).sort((a, b) => b.hors_sujet - a.hors_sujet || b.utile - a.utile);
  const dests: Cfg[] = v?.data?.destinataires ?? [];
  const nomLecteur = (e: string) => e === "console" ? "Administrateur (console)" : (dests.find((d) => String(d.email).toLowerCase() === e)?.nom ?? e);
  const lecteurs = Object.entries(pref.par_lecteur).sort((a, b) => (b[1].utile.length + b[1].hors_sujet.length) - (a[1].utile.length + a[1].hors_sujet.length));
  const themes: Cfg[] = v?.data?.themes ?? [];
  const parNom = (nom: string) => themes.find((x) => x.nom === nom);
  const total = stats.reduce((a, s) => ({ u: a.u + s.utile, h: a.h + s.hors_sujet }), { u: 0, h: 0 });
  const suggestions = stats.filter((s) => s.hors_sujet >= MIN_HS && s.hors_sujet >= s.utile);
  const base = `/admin/${slug}/retours`;
  // Tri de la carte « Derniers avis » : un clic sur un titre de colonne, un second pour inverser.
  const sp = await searchParams;
  const COLS: Record<string, (d: Record<string, string>) => string> = {
    date: (d) => String(d.updated_at), avis: (d) => d.valeur, article: (d) => String(d.titre ?? "").toLowerCase(),
    theme: (d) => String(d.theme ?? "").toLowerCase(), lecteur: (d) => nomLecteur(String(d.email ?? "").toLowerCase()).toLowerCase(),
  };
  const tri = sp.tri && COLS[sp.tri] ? sp.tri : "date";
  const sens = sp.sens === "asc" || sp.sens === "desc" ? sp.sens : tri === "date" ? "desc" : "asc";
  const tries = [...derniers].sort((a, b) => { const x = tri === "date" ? new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime() : COLS[tri](a).localeCompare(COLS[tri](b), "fr"); return (sens === "asc" ? x : -x) || new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(); });
  const th = (cle: string, libelle: string) => (
    <th aria-sort={tri === cle ? (sens === "asc" ? "ascending" : "descending") : undefined}>
      <Link href={`${base}?jours=${jours}&tri=${cle}&sens=${tri === cle && sens === "asc" ? "desc" : tri === cle ? "asc" : cle === "date" ? "desc" : "asc"}#avis`} scroll={false} style={{ color: "inherit", textDecoration: "none", whiteSpace: "nowrap" }}>{libelle} <span aria-hidden="true" style={{ color: tri === cle ? "var(--accent)" : "var(--muted)" }}>{tri === cle ? (sens === "asc" ? "↑" : "↓") : "↕"}</span></Link>
    </th>
  );

  return (
    <>
      <div className="row seg period" role="tablist" aria-label="Éditions et retours">
        <Link role="tab" aria-selected={false} className="btn s" href={`/admin/${slug}/editions`}>Éditions</Link>
        <Link role="tab" aria-selected={false} className="btn s" href={`/admin/${slug}/editions?vue=articles`}>Articles envoyés</Link>
        <Link role="tab" aria-selected={true} className="btn s p" href={base}>Retours des lecteurs</Link>
      </div>
      <div className="row between">
        <h1>Retours des lecteurs</h1>
        <div className="row seg period">{[7, 30, 90].map((j) => <Link key={j} className={`btn s ${j === jours ? "p" : ""}`} href={`${base}?jours=${j}`}>{j} jours</Link>)}</div>
      </div>
      <p className="muted" style={{ margin: 0 }}>Chaque article du mail porte deux liens « Utile » et « Hors sujet ». Echo lit ces retours à chaque édition et ajuste la notation <strong>lecteur par lecteur</strong> : un « hors sujet » ne retire l&apos;article que du mail de celui qui l&apos;a donné. Il ne s&apos;applique à tous que si {CONVERGENCE} lecteurs ou plus vont dans le même sens, ou si l&apos;avis vient de la console (page Éditions).</p>

      <div className="grid kpis">
        <div className="card kpi"><div className="muted">Avis reçus</div><div className="v">{total.u + total.h}</div><div className="muted">sur {jours} jours</div></div>
        <div className="card kpi"><div className="muted">Jugés utiles</div><div className="v">{total.u}</div><div className="muted">{total.u + total.h ? Math.round((100 * total.u) / (total.u + total.h)) : 0} %</div></div>
        <div className="card kpi"><div className="muted">Jugés hors sujet</div><div className="v">{total.h}</div><div className="muted">{total.u + total.h ? Math.round((100 * total.h) / (total.u + total.h)) : 0} %</div></div>
      </div>

      <section className="card">
        <h2>Ce que chaque lecteur a appris à Echo</h2>
        <p className="muted" style={{ margin: "4px 0 12px" }}>Ces préférences ne jouent que sur le mail de la personne concernée, à ±1 point sur des articles semblables.</p>
        {lecteurs.length === 0 ? <div className="empty"><div className="empty-ico" aria-hidden="true">💬</div><strong>Aucun avis de lecteur sur la période</strong><span>Les clics « Utile » et « Hors sujet » des mails apparaîtront ici, par personne.</span></div> : (
          <div className="pref-grid">{lecteurs.map(([email, p]) => {
            const th = Object.entries(p.par_theme).sort((a, b) => (b[1].utile + b[1].hors_sujet) - (a[1].utile + a[1].hors_sujet));
            return (
              <div key={email} className="pref">
                <div className="row between" style={{ alignItems: "baseline" }}><strong>{nomLecteur(email)}</strong><span className="muted" style={{ fontSize: 13 }}>{p.utile.length} utile{p.utile.length > 1 ? "s" : ""} · {p.hors_sujet.length} hors sujet</span></div>
                <div className="pref-themes">{th.map(([nom, x]) => <span key={nom} className={`tag ${x.hors_sujet > x.utile ? "ko" : x.utile > x.hors_sujet ? "ok" : ""}`} title={`${x.utile} utile(s), ${x.hors_sujet} hors sujet`}>{x.hors_sujet > x.utile ? "− " : x.utile > x.hors_sujet ? "+ " : ""}{nom}</span>)}</div>
                <details className="pli" style={{ marginTop: 8 }}>
                  <summary><span className="muted">Repartir de zéro pour ce lecteur</span></summary>
                  <form action={supprimerAvisLecteur} className="row" style={{ marginTop: 8, alignItems: "center" }}>
                    <input type="hidden" name="slug" value={slug} /><input type="hidden" name="email" value={email} /><input type="hidden" name="jours" value={jours} />
                    <button className="btn s d" type="submit">Effacer tous ses avis</button><span className="muted" style={{ fontSize: 12.5 }}>Définitif. Echo oublie ses préférences dès la prochaine édition.</span>
                  </form>
                </details>
              </div>
            );
          })}</div>
        )}
        {(pref.collectif.themes_convergents.length > 0 || pref.collectif.articles_convergents.length > 0 || pref.collectif.console.length > 0) && (
          <div className="pref-collectif">
            <strong>S&apos;applique à tous les lecteurs</strong>
            <ul>
              {pref.collectif.themes_convergents.map((x) => <li key={x.theme}>Thème <strong>{x.theme}</strong> : {x.lecteurs_hors_sujet >= CONVERGENCE ? `jugé hors sujet par ${x.lecteurs_hors_sujet} lecteurs` : `jugé utile par ${x.lecteurs_utile} lecteurs`}</li>)}
              {pref.collectif.articles_convergents.map((x, i) => <li key={i}>« {x.titre} » : {x.valeur === "utile" ? "utile" : "hors sujet"} pour {x.lecteurs} lecteurs</li>)}
              {pref.collectif.console.length > 0 && <li>{pref.collectif.console.length} note{pref.collectif.console.length > 1 ? "s" : ""} de l&apos;administrateur dans la console</li>}
            </ul>
          </div>
        )}
      </section>

      <section className="card">
        <h2>Ajustements suggérés</h2>
        {suggestions.length === 0 ? (
          <p className="muted">Aucun thème ne cumule assez d&apos;avis « hors sujet » ({MIN_HS} au moins, et plus que d&apos;avis utiles).</p>
        ) : suggestions.map((s) => {
          const th = parNom(s.theme);
          return (
            <div key={s.theme} className="row between" style={{ padding: "12px 0", borderBottom: "1px solid #EEF0F4" }}>
              <div><strong>{s.theme}</strong> <span className="muted">· {s.hors_sujet} hors sujet, {s.utile} utile(s)</span>
                <div className="muted">Pistes : ajouter des mots à exclure, préciser les mots-clés, baisser la priorité ou désactiver le thème.</div></div>
              {th ? (
                <div className="row">
                  <Link className="btn s" href={`/admin/${slug}/themes?id=${th.id}`}>Modifier le thème</Link>
                  {th.priorite === "haute" && (<form action={setPriorite}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={th.id} /><input type="hidden" name="priorite" value="normale" /><button className="btn s" type="submit">Passer en priorité normale</button></form>)}
                  {th.actif && (<form action={toggleTheme}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={th.id} /><button className="btn s d" type="submit">Désactiver</button></form>)}
                </div>
              ) : <span className="muted">Thème introuvable dans la configuration</span>}
            </div>
          );
        })}
        <p className="muted" style={{ marginBottom: 0 }}>Ces boutons modifient le brouillon : publiez-le depuis la barre du haut pour l&apos;appliquer.</p>
      </section>

      <section className="card"><h2>Par thème</h2><div className="scroll"><table className="cards">
        <thead><tr><th>Thème</th><th>Utile</th><th>Hors sujet</th><th>Part hors sujet</th></tr></thead>
        <tbody>{stats.map((s) => {
          const n = s.utile + s.hors_sujet;
          const p = n ? Math.round((100 * s.hors_sujet) / n) : 0;
          return <tr key={s.theme}><td data-label="Thème" data-titre="">{s.theme}</td><td data-label="Utile">{s.utile}</td><td data-label="Hors sujet">{s.hors_sujet}</td><td data-label="Part hors sujet" data-badge=""><span className={`tag ${p >= 50 ? "ko" : p >= 25 ? "warn" : "ok"}`}>{p} %</span></td></tr>;
        })}{!stats.length && <tr><td data-vide="" colSpan={4} className="muted">Aucun retour sur la période.</td></tr>}</tbody>
      </table></div></section>

      <section className="card" id="avis"><h2>Derniers avis</h2><p className="muted" style={{ margin: "4px 0 10px" }}>Un clic par erreur dans un mail ? Corrigez l&apos;avis ou effacez-le : Echo en tient compte dès la prochaine édition.</p><div className="scroll"><table className="cards">
        <thead><tr>{th("date", "Date")}{th("avis", "Avis")}{th("article", "Article")}{th("theme", "Thème")}{th("lecteur", "Lecteur")}<th></th></tr></thead>
        <tbody>{tries.map((d, i) => (
          <tr key={i}>
            <td data-label="Date" style={{ whiteSpace: "nowrap" }}>{fmt(d.updated_at)}</td>
            <td data-label="Avis" data-badge=""><span className={`tag ${d.valeur === "utile" ? "ok" : "ko"}`}>{d.valeur === "utile" ? "Utile" : "Hors sujet"}</span>{d.mode === "test" && <span className="tag" style={{ marginLeft: 4 }}>test</span>}</td>
            <td data-label="Article" data-titre="">{d.url ? <a href={d.url} target="_blank" rel="noreferrer">{d.titre}</a> : d.titre}</td>
            <td data-label="Thème" className="muted">{d.theme}</td>
            <td data-label="Lecteur" data-wide="" className="muted">{nomLecteur(String(d.email ?? "").toLowerCase())}</td>
            <td data-label="" data-wide=""><div className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
              <form action={modifierAvis}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="lien" value={d.lien_id} /><input type="hidden" name="jours" value={jours} /><input type="hidden" name="tri" value={tri} /><input type="hidden" name="sens" value={sens} /><input type="hidden" name="valeur" value={d.valeur === "utile" ? "hors_sujet" : "utile"} /><button className="btn s" type="submit" title="Corriger cet avis" style={{ whiteSpace: "nowrap" }}>{d.valeur === "utile" ? "→ Hors sujet" : "→ Utile"}</button></form>
              <form action={supprimerAvis}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="lien" value={d.lien_id} /><input type="hidden" name="jours" value={jours} /><input type="hidden" name="tri" value={tri} /><input type="hidden" name="sens" value={sens} /><button className="btn s d" type="submit" title="Effacer cet avis">Effacer</button></form>
            </div></td>
          </tr>
        ))}{!derniers.length && <tr><td data-vide="" colSpan={6} className="muted">Aucun avis pour l&apos;instant.</td></tr>}</tbody>
      </table></div></section>
    </>
  );
}
