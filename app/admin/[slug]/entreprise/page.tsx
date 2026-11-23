import { tenantBySlug, working } from "@/lib/config";
import { importerImplantations, saveEntreprise } from "../../actions";

export const dynamic = "force-dynamic";

type Imp = { nom: string; adresse?: string; cp?: string; ville?: string };

export default async function Entreprise({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = (await tenantBySlug(slug))!;
  const { v } = await working(t.id);
  const e = v?.data?.entreprise ?? {};
  const imp: Imp[] = e.implantations ?? [];
  const parDept = new Map<string, number>();
  for (const x of imp) { const k = (x.cp ?? "").slice(0, 2) || "—"; parDept.set(k, (parDept.get(k) ?? 0) + 1); }
  const depts = [...parDept.entries()].sort((a, b) => b[1] - a[1]);
  const T = (k: string, v: unknown) => (typeof v === "string" ? v : "");

  return (
    <form action={saveEntreprise} className="reg">
      <input type="hidden" name="slug" value={slug} />
      <div className="row between"><h1>Dossier d&apos;entreprise</h1><button className="btn p" type="submit">Enregistrer dans le brouillon</button></div>
      <p className="muted" style={{ margin: 0 }}>La connaissance que Claude confronte à chaque article : où vous êtes, qui vous concurrence, ce qui compte pour vous. C&apos;est ce qui transforme « Amplifon ouvre à Boulogne » en « à 1 km de votre centre de Boulogne-Billancourt ». Plus ce dossier est précis, plus les enjeux et les actions sont justes.</p>

      <div className="reg-grid">
        <div className="reg-main">
          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">📍</span><div><h2>Implantations</h2><p className="muted">{imp.length} site{imp.length > 1 ? "s" : ""}. Une ligne par site : <code>Nom | Adresse | Code postal | Ville</code>. Claude signale tout signal proche d&apos;un site (ouverture d&apos;un concurrent, décision locale).</p></div></header>
            {depts.length > 0 && <div className="chips-dept">{depts.map(([d, n]) => <span key={d} className="tag">{d} · {n}</span>)}</div>}
            <textarea name="implantations" style={{ minHeight: 220, fontFamily: "ui-monospace, monospace", fontSize: 13 }} defaultValue={imp.map((x) => [x.nom, x.adresse ?? "", x.cp ?? "", x.ville ?? ""].join(" | ")).join("\n")} placeholder={"Paris 16e - Victor Hugo | 130 Avenue Victor Hugo | 75116 | Paris"} />
            {imp.length === 0 && (
              <div className="row" style={{ alignItems: "center", gap: 12 }}><button className="btn s" formAction={importerImplantations} type="submit">Importer la liste fournie au démarrage</button><span className="hint" style={{ margin: 0 }}>Ou collez vos sites ci-dessus, un par ligne (un tableur exporté en « Nom | Adresse | CP | Ville » convient).</span></div>
            )}
          </section>

          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">⚔️</span><div><h2>Concurrents</h2><p className="muted">Une ligne par concurrent : <code>Nom | ce qu&apos;il faut savoir</code>. Claude qualifie tout mouvement de ces acteurs en risque ou opportunité, et les compare à vous.</p></div></header>
            <textarea name="concurrents" style={{ minHeight: 140 }} defaultValue={((e.concurrents ?? []) as { nom: string; note?: string }[]).map((x) => [x.nom, x.note ?? ""].filter(Boolean).join(" | ")).join("\n")} placeholder={"Concurrent A | Leader national, en rachat\nConcurrent B | Enseigne qui se diversifie vers votre métier"} />
          </section>

          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">📊</span><div><h2>Chiffres clés</h2><p className="muted">Ce qui permet à Claude de chiffrer un enjeu : nombre de patients, panier moyen, part du 100 % Santé, renouvellements attendus, effectifs, CA par région… Restez approximatif si besoin, mais donnez des ordres de grandeur.</p></div></header>
            <textarea name="chiffres_cles" style={{ minHeight: 120 }} defaultValue={T("chiffres_cles", e.chiffres_cles)} placeholder={"Exemple : 90 sites dont 50 en Île-de-France ; 40 % du chiffre d'affaires sur l'offre réglementée ; forte vague de renouvellements attendue en 2027."} />
          </section>

          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">🧭</span><div><h2>Projets et priorités du moment</h2><p className="muted">Ce que la direction a en tête ces prochains mois. Un signal lié à un projet en cours monte en priorité.</p></div></header>
            <textarea name="projets" style={{ minHeight: 100 }} defaultValue={T("projets", e.projets)} placeholder={"Exemple : ouvertures prévues à Lyon et Strasbourg ; recrutement de 8 personnes ; lancement d'une nouvelle offre au printemps."} />
          </section>

          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">🤝</span><div><h2>Fournisseurs et partenaires</h2><p className="muted">Fabricants, centrales, assureurs, réseaux de soins. Un mouvement chez eux vous concerne directement.</p></div></header>
            <textarea name="fournisseurs" style={{ minHeight: 80 }} defaultValue={T("fournisseurs", e.fournisseurs)} placeholder={"Exemple : vos trois principaux fabricants ou fournisseurs ; les réseaux, assureurs ou plateformes dont vous dépendez."} />
          </section>

          <section className="card sec">
            <header className="sec-h"><span className="sec-ico" aria-hidden="true">📅</span><div><h2>Calendrier à surveiller</h2><p className="muted">Une ligne par échéance : <code>AAAA-MM-JJ | libellé</code>. Les dossiers suivis ajoutent les leurs automatiquement.</p></div></header>
            <textarea name="calendrier" style={{ minHeight: 90, fontFamily: "ui-monospace, monospace", fontSize: 13 }} defaultValue={((e.calendrier ?? []) as { date: string; libelle: string }[]).map((x) => `${x.date} | ${x.libelle}`).join("\n")} placeholder={"2026-12-15 | Vote du budget de votre secteur\n2027-01-01 | Entrée en vigueur d'une nouvelle règle"} />
          </section>
        </div>

        <aside className="reg-side">
          <div className="card resume">
            <div className="resume-t">Ce que Claude saura</div>
            <ul>
              <li><strong>{imp.length}</strong> implantation{imp.length > 1 ? "s" : ""}{depts.length ? ` dans ${depts.length} département${depts.length > 1 ? "s" : ""}` : ""} : repère les signaux locaux.</li>
              <li><strong>{(e.concurrents ?? []).length}</strong> concurrent{(e.concurrents ?? []).length > 1 ? "s" : ""} nommé{(e.concurrents ?? []).length > 1 ? "s" : ""} : suit leurs mouvements.</li>
              <li>{e.chiffres_cles ? "Chiffres clés renseignés : enjeux chiffrés." : <span style={{ color: "var(--warn)" }}>Pas de chiffres clés : enjeux qualitatifs seulement.</span>}</li>
              <li>{e.projets ? "Projets connus : priorise les signaux liés." : <span style={{ color: "var(--warn)" }}>Pas de projets renseignés.</span>}</li>
              <li><strong>{(e.calendrier ?? []).length}</strong> échéance{(e.calendrier ?? []).length > 1 ? "s" : ""} au calendrier.</li>
            </ul>
            <button className="btn p" type="submit" style={{ width: "100%" }}>Enregistrer dans le brouillon</button>
            <div className="hint" style={{ textAlign: "center" }}>Puis « Publier » dans la barre du haut.</div>
          </div>
        </aside>
      </div>
    </form>
  );
}
