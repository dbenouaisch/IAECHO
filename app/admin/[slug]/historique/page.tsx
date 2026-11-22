import { historique, tenantBySlug } from "@/lib/config";

export const dynamic = "force-dynamic";

const fmt = (d: string) => new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });
const IMPACT: Record<string, [string, string]> = { opportunite: ["ok", "Opportunité"], info: ["warn", "Info"], risque: ["ko", "Risque"] };

export default async function Historique({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = (await tenantBySlug(slug))!;
  const rows = await historique(t.id, 30);
  return (
    <>
      <h1>Historique des envois</h1>
      <p className="muted" style={{ margin: 0 }}>{rows.length} articles envoyés en édition réelle sur 30 jours. Echo s&apos;en sert pour ne pas renvoyer un même sujet.</p>
      <section className="card"><div className="scroll"><table>
        <thead><tr><th>Date</th><th>Thème</th><th>Article</th><th>Note</th><th>Impact</th></tr></thead>
        <tbody>{rows.map((r, i) => {
          const im = IMPACT[String(r.impact_type)];
          return (
            <tr key={i}>
              <td style={{ whiteSpace: "nowrap" }}>{fmt(String(r.date_envoi))}</td>
              <td className="muted">{r.theme}</td>
              <td>{r.url ? <a href={String(r.url)} target="_blank" rel="noreferrer">{r.titre}</a> : r.titre}<div className="muted">{r.source}</div></td>
              <td>{r.score ?? "—"}</td>
              <td>{im ? <span className={`tag ${im[0]}`}>{im[1]}{r.impact_niveau ? ` · ${r.impact_niveau}` : ""}</span> : "—"}</td>
            </tr>
          );
        })}</tbody>
      </table></div></section>
    </>
  );
}
