import Link from "next/link";
import { lien } from "@/lib/avis";
import { voter } from "../../actions";
import AutoSubmit from "./AutoSubmit";

export const dynamic = "force-dynamic";
export const metadata = { title: "Merci pour votre retour", robots: { index: false, follow: false } };

export default async function Avis({ params, searchParams }: { params: Promise<{ id: string; v: string }>; searchParams: Promise<{ ok?: string }> }) {
  const { id, v } = await params;
  const { ok } = await searchParams;
  const valide = v === "utile" || v === "hors-sujet";
  const l = valide ? await lien(id) : null;
  const ident = (l?.identite ?? {}) as Record<string, string>;
  const bandeau = ident.couleur_bandeau || "#30395C";
  const agent = ident.nom_agent || "Echo";
  const autre = v === "utile" ? "hors-sujet" : "utile";

  return (
    <main style={{ maxWidth: 560, margin: "10vh auto", padding: "0 20px" }}>
      <div style={{ borderRadius: 12, overflow: "hidden", border: "1px solid #E3E6ED", background: "#fff" }}>
        <div style={{ background: bandeau, color: "#fff", padding: "16px 22px", fontFamily: "Raleway,Arial,sans-serif", fontWeight: 800 }}>
          {agent}{l?.client ? ` · ${l.client as string}` : ""}
        </div>
        <div style={{ padding: 22, display: "flex", flexDirection: "column", gap: 12 }}>
          {!l ? (
            <p style={{ margin: 0 }}>Ce lien n&apos;est plus valable (les liens de retour expirent après 60 jours).</p>
          ) : ok ? (
            <>
              <h1 style={{ fontSize: 22, margin: 0 }}>Merci, c&apos;est noté.</h1>
              <p style={{ margin: 0 }}>
                Vous avez jugé cet article <strong>{v === "utile" ? "utile" : "hors sujet"}</strong> :<br />
                {l.url ? <a href={l.url as string} target="_blank" rel="noreferrer">{l.titre as string}</a> : (l.titre as string)}
              </p>
              <p className="muted" style={{ margin: 0 }}>Vos retours servent à affiner les prochaines éditions. Vous pouvez fermer cette page.</p>
              <Link href={`/a/${id}/${autre}`} style={{ fontSize: 14 }}>Finalement, je le trouve {autre === "utile" ? "utile" : "hors sujet"}</Link>
            </>
          ) : (
            <>
              <p style={{ margin: 0 }}>Enregistrement de votre retour sur : <strong>{l.titre as string}</strong>…</p>
              <form id="avis" action={voter}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="v" value={v} />
                <button className="btn p" type="submit">Confirmer : {v === "utile" ? "utile" : "hors sujet"}</button>
              </form>
              <AutoSubmit formId="avis" />
            </>
          )}
        </div>
      </div>
    </main>
  );
}
