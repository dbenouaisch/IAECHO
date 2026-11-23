/** Graphiques SVG légers pour le tableau de bord (aucune dépendance, lisibles sur mobile). */

const C = { bande: "#30395C", accent: "#FF6701", ok: "#1A6B43", warn: "#9A3E00", ko: "#9C2119", gris: "#D5D9E2", muted: "#8A93A5" };

export function BarresJour({ data }: { data: { jour: string; n: number }[] }) {
  const W = 600, H = 140, pad = 22;
  const max = Math.max(1, ...data.map((d) => d.n));
  const bw = (W - pad * 2) / data.length;
  const fmt = (k: string) => { const d = new Date(k + "T12:00:00"); return `${d.getDate()}/${d.getMonth() + 1}`; };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Articles envoyés par jour sur 30 jours" style={{ display: "block", overflow: "visible" }}>
      {[0, 0.5, 1].map((p) => (
        <g key={p}><line x1={pad} x2={W - pad} y1={H - 24 - p * (H - 44)} y2={H - 24 - p * (H - 44)} stroke="#EEF0F4" />
          <text x={pad - 6} y={H - 21 - p * (H - 44)} fontSize="10" fill={C.muted} textAnchor="end">{Math.round(p * max)}</text></g>
      ))}
      {data.map((d, i) => {
        const h = (d.n / max) * (H - 44);
        const x = pad + i * bw + bw * 0.2;
        return (
          <g key={d.jour}>
            <title>{`${fmt(d.jour)} : ${d.n} article${d.n > 1 ? "s" : ""}`}</title>
            <rect x={x} y={H - 24 - h} width={bw * 0.6} height={h} rx="2" fill={d.n ? C.accent : C.gris} opacity={d.n ? 1 : 0.5} />
            {i % 5 === 0 && <text x={x + bw * 0.3} y={H - 8} fontSize="10" fill={C.muted} textAnchor="middle">{fmt(d.jour)}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export function Anneau({ parts, centre, sous }: { parts: { label: string; n: number; couleur: string }[]; centre: string; sous?: string }) {
  const total = parts.reduce((s, p) => s + p.n, 0);
  const r = 44, cx = 60, cy = 60, circ = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="row" style={{ alignItems: "center", gap: 18, flexWrap: "nowrap" }}>
      <svg viewBox="0 0 120 120" width="120" height="120" role="img" aria-label={centre}>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#EEF0F4" strokeWidth="14" />
        {total > 0 && parts.map((p) => {
          const len = (p.n / total) * circ;
          const el = <circle key={p.label} cx={cx} cy={cy} r={r} fill="none" stroke={p.couleur} strokeWidth="14" strokeDasharray={`${len} ${circ - len}`} strokeDashoffset={-acc} transform={`rotate(-90 ${cx} ${cy})`}><title>{`${p.label} : ${p.n}`}</title></circle>;
          acc += len;
          return el;
        })}
        <text x={cx} y={cy + 2} textAnchor="middle" fontSize="22" fontWeight="800" fill={C.bande} fontFamily="Raleway,Arial">{centre}</text>
        {sous && <text x={cx} y={cy + 18} textAnchor="middle" fontSize="10" fill={C.muted}>{sous}</text>}
      </svg>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 14 }}>
        {parts.map((p) => (
          <div key={p.label} className="row" style={{ gap: 8, alignItems: "center" }}>
            <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 3, background: p.couleur, display: "inline-block" }} />
            <span>{p.label}</span><strong>{p.n}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

export function BarresTheme({ data }: { data: { theme: string; envoyes: number; utile: number; hors_sujet: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.envoyes));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {data.map((d) => {
        const tot = d.utile + d.hors_sujet;
        const taux = tot ? Math.round((100 * d.utile) / tot) : null;
        return (
          <div key={d.theme} className="theme-bar">
            <div className="theme-bar-l" title={d.theme}>{d.theme}</div>
            <div className="theme-bar-t">
              <div style={{ width: `${(100 * d.envoyes) / max}%`, background: C.bande, height: 12, borderRadius: 6, minWidth: d.envoyes ? 4 : 0 }} />
              <span className="muted" style={{ fontSize: 12 }}>{d.envoyes}</span>
            </div>
            <div className="theme-bar-s">
              {taux === null ? <span className="muted" style={{ fontSize: 12 }}>—</span>
                : <span className={`tag ${taux >= 70 ? "ok" : taux >= 40 ? "warn" : "ko"}`} title={`${d.utile} utile(s), ${d.hors_sujet} hors sujet`}>{taux} %</span>}
            </div>
          </div>
        );
      })}
      {!data.length && <p className="muted" style={{ margin: 0 }}>Aucun article envoyé sur 30 jours.</p>}
    </div>
  );
}

export const COULEURS = C;
