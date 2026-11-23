/* Carte de France des implantations : bulles proportionnelles par département, encart Île-de-France,
   hors métropole en liste. Composant serveur, SVG pur (aucune dépendance), portable pour tout client. */

type Imp = { nom: string; adresse?: string; cp?: string; ville?: string };

const NOMS: Record<string, string> = {
  "01": "Ain", "02": "Aisne", "03": "Allier", "04": "Alpes-de-Haute-Provence", "05": "Hautes-Alpes", "06": "Alpes-Maritimes", "07": "Ardèche", "08": "Ardennes", "09": "Ariège",
  "10": "Aube", "11": "Aude", "12": "Aveyron", "13": "Bouches-du-Rhône", "14": "Calvados", "15": "Cantal", "16": "Charente", "17": "Charente-Maritime", "18": "Cher", "19": "Corrèze",
  "2A": "Corse-du-Sud", "2B": "Haute-Corse", "21": "Côte-d'Or", "22": "Côtes-d'Armor", "23": "Creuse", "24": "Dordogne", "25": "Doubs", "26": "Drôme", "27": "Eure", "28": "Eure-et-Loir", "29": "Finistère",
  "30": "Gard", "31": "Haute-Garonne", "32": "Gers", "33": "Gironde", "34": "Hérault", "35": "Ille-et-Vilaine", "36": "Indre", "37": "Indre-et-Loire", "38": "Isère", "39": "Jura",
  "40": "Landes", "41": "Loir-et-Cher", "42": "Loire", "43": "Haute-Loire", "44": "Loire-Atlantique", "45": "Loiret", "46": "Lot", "47": "Lot-et-Garonne", "48": "Lozère", "49": "Maine-et-Loire",
  "50": "Manche", "51": "Marne", "52": "Haute-Marne", "53": "Mayenne", "54": "Meurthe-et-Moselle", "55": "Meuse", "56": "Morbihan", "57": "Moselle", "58": "Nièvre", "59": "Nord",
  "60": "Oise", "61": "Orne", "62": "Pas-de-Calais", "63": "Puy-de-Dôme", "64": "Pyrénées-Atlantiques", "65": "Hautes-Pyrénées", "66": "Pyrénées-Orientales", "67": "Bas-Rhin", "68": "Haut-Rhin", "69": "Rhône",
  "70": "Haute-Saône", "71": "Saône-et-Loire", "72": "Sarthe", "73": "Savoie", "74": "Haute-Savoie", "75": "Paris", "76": "Seine-Maritime", "77": "Seine-et-Marne", "78": "Yvelines", "79": "Deux-Sèvres",
  "80": "Somme", "81": "Tarn", "82": "Tarn-et-Garonne", "83": "Var", "84": "Vaucluse", "85": "Vendée", "86": "Vienne", "87": "Haute-Vienne", "88": "Vosges", "89": "Yonne",
  "90": "Territoire de Belfort", "91": "Essonne", "92": "Hauts-de-Seine", "93": "Seine-Saint-Denis", "94": "Val-de-Marne", "95": "Val-d'Oise",
  "971": "Guadeloupe", "972": "Martinique", "973": "Guyane", "974": "La Réunion", "976": "Mayotte", "98": "Monaco / Outre-mer",
};

/* Centres approximatifs des départements (longitude, latitude). */
const CENTRES: Record<string, [number, number]> = {
  "01": [5.35, 46.1], "02": [3.55, 49.55], "03": [3.2, 46.4], "04": [6.25, 44.1], "05": [6.3, 44.65], "06": [7.1, 43.95], "07": [4.4, 44.75], "08": [4.65, 49.65], "09": [1.5, 42.95],
  "10": [4.15, 48.3], "11": [2.4, 43.1], "12": [2.7, 44.3], "13": [5.1, 43.55], "14": [-0.4, 49.1], "15": [2.65, 45.05], "16": [0.2, 45.7], "17": [-0.75, 45.75], "18": [2.5, 47.1], "19": [1.9, 45.35],
  "2A": [8.95, 41.85], "2B": [9.25, 42.4], "21": [4.8, 47.45], "22": [-2.9, 48.45], "23": [2.0, 46.1], "24": [0.75, 45.1], "25": [6.35, 47.15], "26": [5.15, 44.7], "27": [1.0, 49.1], "28": [1.35, 48.4], "29": [-4.05, 48.25],
  "30": [4.2, 43.95], "31": [1.2, 43.4], "32": [0.45, 43.65], "33": [-0.55, 44.8], "34": [3.4, 43.6], "35": [-1.65, 48.15], "36": [1.6, 46.8], "37": [0.7, 47.25], "38": [5.6, 45.25], "39": [5.7, 46.75],
  "40": [-0.8, 43.95], "41": [1.4, 47.6], "42": [4.2, 45.75], "43": [3.8, 45.1], "44": [-1.75, 47.35], "45": [2.35, 47.9], "46": [1.6, 44.6], "47": [0.45, 44.35], "48": [3.5, 44.5], "49": [-0.55, 47.4],
  "50": [-1.35, 49.05], "51": [4.25, 48.95], "52": [5.2, 48.1], "53": [-0.65, 48.1], "54": [6.15, 48.75], "55": [5.35, 49.0], "56": [-2.8, 47.85], "57": [6.6, 49.05], "58": [3.5, 47.1], "59": [3.2, 50.45],
  "60": [2.4, 49.4], "61": [0.1, 48.6], "62": [2.3, 50.5], "63": [3.15, 45.75], "64": [-0.8, 43.25], "65": [0.15, 43.05], "66": [2.5, 42.6], "67": [7.55, 48.65], "68": [7.25, 47.85], "69": [4.65, 45.85],
  "70": [6.1, 47.65], "71": [4.5, 46.65], "72": [0.2, 47.95], "73": [6.4, 45.45], "74": [6.4, 46.05], "75": [2.35, 48.86], "76": [1.0, 49.65], "77": [2.95, 48.6], "78": [1.85, 48.8], "79": [-0.35, 46.55],
  "80": [2.3, 49.95], "81": [2.15, 43.8], "82": [1.3, 44.1], "83": [6.25, 43.45], "84": [5.15, 44.0], "85": [-1.3, 46.65], "86": [0.45, 46.55], "87": [1.25, 45.9], "88": [6.4, 48.2], "89": [3.55, 47.85],
  "90": [6.85, 47.6], "91": [2.25, 48.5], "92": [2.25, 48.85], "93": [2.45, 48.92], "94": [2.45, 48.78], "95": [2.15, 49.05],
};

/* Contour simplifié de la France métropolitaine (longitude, latitude), sens horaire depuis Dunkerque. */
const CONTOUR: [number, number][] = [
  [2.38, 51.05], [1.85, 50.96], [1.6, 50.73], [1.58, 50.4], [1.5, 50.2], [1.08, 49.92], [0.1, 49.5], [0.23, 49.42], [-0.4, 49.34], [-1.1, 49.4], [-1.62, 49.66], [-1.95, 49.72], [-1.85, 49.3], [-1.6, 48.84], [-1.5, 48.63],
  [-2.0, 48.66], [-2.3, 48.68], [-2.76, 48.55], [-3.05, 48.8], [-3.98, 48.73], [-4.6, 48.55], [-4.75, 48.03], [-4.3, 47.8], [-3.9, 47.85], [-3.37, 47.7], [-3.12, 47.5], [-2.76, 47.55], [-2.3, 47.3], [-2.1, 47.1],
  [-2.2, 46.9], [-1.78, 46.5], [-1.15, 46.16], [-1.05, 45.9], [-1.1, 45.6], [-1.2, 45.0], [-1.25, 44.65], [-1.3, 44.2], [-1.52, 43.5], [-1.78, 43.37], [-1.2, 43.08], [-0.5, 42.85], [0.3, 42.7], [0.7, 42.78],
  [1.4, 42.6], [1.95, 42.42], [2.55, 42.35], [3.17, 42.43], [3.05, 42.9], [3.1, 43.15], [3.7, 43.4], [4.1, 43.55], [4.6, 43.4], [5.0, 43.35], [5.37, 43.28], [5.7, 43.17], [5.95, 43.08], [6.3, 43.1], [6.65, 43.25],
  [6.85, 43.45], [7.05, 43.56], [7.3, 43.7], [7.52, 43.79], [7.65, 44.1], [7.1, 44.3], [6.95, 44.5], [6.88, 44.9], [7.05, 45.2], [6.85, 45.6], [7.02, 45.9], [6.8, 46.15], [6.15, 46.2], [6.05, 46.55], [6.5, 46.95],
  [7.0, 47.35], [7.58, 47.58], [7.6, 48.0], [8.1, 48.7], [8.22, 48.97], [7.9, 49.05], [7.3, 49.15], [6.6, 49.3], [6.2, 49.5], [5.8, 49.55], [5.1, 49.78], [4.85, 50.15], [4.4, 49.95], [4.1, 50.3], [3.6, 50.5], [3.2, 50.8], [2.9, 50.95], [2.55, 51.08],
];
const CORSE: [number, number][] = [[9.35, 43.0], [9.47, 42.75], [9.55, 42.3], [9.4, 41.75], [9.2, 41.4], [8.9, 41.5], [8.7, 41.92], [8.6, 42.3], [8.72, 42.57], [9.05, 42.68], [9.3, 42.85]];

const IDF = ["75", "77", "78", "91", "92", "93", "94", "95"];
/* Encart Île-de-France : disposition schématique (centre, petite couronne, grande couronne). */
const IDF_POS: Record<string, [number, number]> = { "75": [0.52, 0.5], "92": [0.29, 0.5], "93": [0.76, 0.24], "94": [0.76, 0.76], "95": [0.52, 0.07], "78": [0.05, 0.5], "77": [0.97, 0.5], "91": [0.52, 0.93] };

const W = 640, H = 600;
const LON0 = -5.3, LAT0 = 51.3, K = 60, COS = Math.cos((46.5 * Math.PI) / 180);
const proj = ([lon, lat]: [number, number]): [number, number] => [(lon - LON0) * K * COS, (LAT0 - lat) * K];
const chemin = (pts: [number, number][]) => pts.map((p, i) => `${i ? "L" : "M"}${proj(p).map((v) => v.toFixed(1)).join(" ")}`).join(" ") + " Z";

function codeDept(cp: string | undefined): string | null {
  const c = (cp ?? "").trim();
  if (!/^\d{5}$/.test(c)) return null;
  if (c.startsWith("97") || c.startsWith("98")) return c.slice(0, 3);
  if (c.startsWith("20")) return Number(c) < 20200 ? "2A" : "2B";
  return c.slice(0, 2);
}

export default function CarteImplantations({ implantations, accent = "#C24E00" }: { implantations: Imp[]; accent?: string }) {
  const parDept = new Map<string, Imp[]>();
  const sansCode: Imp[] = [];
  for (const x of implantations) {
    const d = codeDept(x.cp);
    if (!d) { sansCode.push(x); continue; }
    parDept.set(d, [...(parDept.get(d) ?? []), x]);
  }
  const metro = [...parDept.entries()].filter(([d]) => CENTRES[d]);
  const horsMetro = [...parDept.entries()].filter(([d]) => !CENTRES[d]);
  const idf = metro.filter(([d]) => IDF.includes(d));
  const nIdf = idf.reduce((s, [, l]) => s + l.length, 0);
  const max = Math.max(1, ...metro.filter(([d]) => !IDF.includes(d)).map(([, l]) => l.length), nIdf);
  const rayon = (n: number, rMin = 11, rMax = 30) => rMin + (rMax - rMin) * Math.sqrt(n / max);
  const villes = (l: Imp[]) => [...new Set(l.map((x) => x.ville || x.nom))].slice(0, 8).join(", ") + (l.length > 8 ? "…" : "");
  const label = (d: string) => `${NOMS[d] ?? d} (${d})`;

  // Bulles hors IDF puis IDF agrégée ; les plus grosses dessinées en premier pour que les petites restent cliquables.
  const bulles = metro.filter(([d]) => !IDF.includes(d)).map(([d, l]) => ({ d, n: l.length, xy: proj(CENTRES[d]), titre: `${label(d)} · ${l.length} site${l.length > 1 ? "s" : ""} : ${villes(l)}` }));
  if (nIdf) bulles.push({ d: "IDF", n: nIdf, xy: proj([2.45, 48.75]), titre: `Île-de-France · ${nIdf} site${nIdf > 1 ? "s" : ""} (détail dans l'encart)` });
  bulles.sort((a, b) => b.n - a.n);
  // Écarte légèrement les bulles qui se chevauchent (départements voisins) sans les éloigner de leur position.
  for (let it = 0; it < 40; it++) {
    for (let i = 0; i < bulles.length; i++) for (let j = i + 1; j < bulles.length; j++) {
      const a = bulles[i], b = bulles[j];
      const dx = b.xy[0] - a.xy[0], dy = b.xy[1] - a.xy[1];
      const dist = Math.hypot(dx, dy) || 0.01, min = rayon(a.n) + rayon(b.n) + 6;
      if (dist < min) { const f = ((min - dist) / dist) * 0.5, wa = b.n / (a.n + b.n), wb = a.n / (a.n + b.n); a.xy = [a.xy[0] - dx * f * wa, a.xy[1] - dy * f * wa]; b.xy = [b.xy[0] + dx * f * wb, b.xy[1] + dy * f * wb]; }
    }
  }

  const total = implantations.length;
  const nDepts = parDept.size;
  const top = [...parDept.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 3);

  return (
    <div className="carte">
      <div className="carte-head">
        <div className="carte-kpi"><b>{total}</b><span>site{total > 1 ? "s" : ""}</span></div>
        <div className="carte-kpi"><b>{nDepts}</b><span>département{nDepts > 1 ? "s" : ""}</span></div>
        {nIdf > 0 && <div className="carte-kpi"><b>{Math.round((100 * nIdf) / Math.max(1, total))} %</b><span>en Île-de-France</span></div>}
        {top.length > 0 && <div className="carte-top muted">Principaux : {top.map(([d, l]) => `${NOMS[d] ?? d} (${l.length})`).join(" · ")}</div>}
      </div>

      <div className="carte-grid">
        <svg viewBox={`0 0 ${W} ${H}`} className="carte-svg" role="img" aria-label={`Carte des ${total} implantations`}>
          <defs>
            <linearGradient id="carte-fond" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F3F6FB" /><stop offset="1" stopColor="#E6EBF4" /></linearGradient>
            <radialGradient id="carte-bulle" cx="35%" cy="30%" r="75%"><stop offset="0" stopColor={accent} stopOpacity=".95" /><stop offset="1" stopColor={accent} /></radialGradient>
            <filter id="carte-ombre" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#30395C" floodOpacity=".28" /></filter>
            <filter id="carte-terre" x="-5%" y="-5%" width="110%" height="110%"><feDropShadow dx="0" dy="4" stdDeviation="5" floodColor="#30395C" floodOpacity=".14" /></filter>
          </defs>
          <g filter="url(#carte-terre)">
            <path d={chemin(CONTOUR)} fill="url(#carte-fond)" stroke="#C9D2E3" strokeWidth="1.2" strokeLinejoin="round" />
            <path d={chemin(CORSE)} fill="url(#carte-fond)" stroke="#C9D2E3" strokeWidth="1.2" strokeLinejoin="round" />
          </g>
          {/* Repères discrets */}
          {[["Paris", 2.35, 48.86], ["Lyon", 4.84, 45.76], ["Marseille", 5.37, 43.3], ["Bordeaux", -0.58, 44.84], ["Lille", 3.06, 50.63], ["Nantes", -1.55, 47.22], ["Strasbourg", 7.75, 48.57], ["Toulouse", 1.44, 43.6]].map(([n, lon, lat]) => {
            const [x, y] = proj([lon as number, lat as number]);
            return <g key={n as string} opacity=".55"><circle cx={x} cy={y} r="1.8" fill="#30395C" /><text x={x + 5} y={y - 4} fontSize="9.5" fill="#30395C" fontFamily="Open Sans,Arial">{n}</text></g>;
          })}
          {bulles.map((b) => {
            const r = rayon(b.n);
            const [x, y] = b.xy;
            return (
              <g key={b.d} className="carte-pt" filter="url(#carte-ombre)">
                <title>{b.titre}</title>
                <circle cx={x} cy={y} r={r} fill="url(#carte-bulle)" stroke="#fff" strokeWidth="2.5" />
                <text x={x} y={y + (b.d === "IDF" ? 1 : r > 16 ? 5 : 4)} textAnchor="middle" fill="#fff" fontFamily="Raleway,Arial" fontWeight="800" fontSize={r > 24 ? 18 : r > 16 ? 14 : 11}>{b.n}</text>
                {b.d !== "IDF" && <text x={x} y={y - r - 4} textAnchor="middle" fontSize="9" fill="#30395C" fontFamily="Open Sans,Arial" fontWeight="600">{b.d}</text>}
                {b.d === "IDF" && <text x={x} y={y + 13} textAnchor="middle" fontSize="7.5" fill="#fff" fontFamily="Open Sans,Arial" fontWeight="600" letterSpacing=".03em">ÎLE-DE-FRANCE</text>}
              </g>
            );
          })}
          <g transform={`translate(18, ${H - 58})`} opacity=".9">
            <text x="0" y="0" fontSize="10" fill="#5B6577" fontFamily="Open Sans,Arial">Taille des bulles = nombre de sites</text>
            {[1, Math.max(2, Math.round(max / 2)), max].filter((v, i, a) => a.indexOf(v) === i).map((n, i) => {
              const r = rayon(n, 8, 16);
              return <g key={n} transform={`translate(${14 + i * 54}, 26)`}><circle r={r} fill={accent} opacity=".85" stroke="#fff" strokeWidth="1.5" /><text y="4" textAnchor="middle" fontSize="9" fill="#fff" fontWeight="700" fontFamily="Raleway,Arial">{n}</text></g>;
            })}
          </g>
        </svg>

        {nIdf > 0 && (
          <div className="carte-idf">
            <div className="carte-idf-h"><b>Île-de-France</b><span className="muted">{nIdf} site{nIdf > 1 ? "s" : ""} · {idf.length} département{idf.length > 1 ? "s" : ""}</span></div>
            <svg viewBox="0 0 320 280" className="carte-svg" role="img" aria-label="Détail Île-de-France">
              <defs>
                <radialGradient id="idf-fond" cx="50%" cy="50%" r="60%"><stop offset="0" stopColor="#EEF2F9" /><stop offset="1" stopColor="#F7F9FC" stopOpacity="0" /></radialGradient>
              </defs>
              <ellipse cx="160" cy="138" rx="150" ry="128" fill="url(#idf-fond)" />
              <ellipse cx="160" cy="138" rx="78" ry="66" fill="none" stroke="#D6DCE8" strokeDasharray="3 4" />
              {IDF.map((d) => {
                const l = parDept.get(d);
                const [px, py] = IDF_POS[d];
                const x = 30 + px * 260, y = 30 + py * 216;
                if (!l) return <g key={d} opacity=".55"><circle cx={x} cy={y} r="9" fill="#fff" stroke="#D6DCE8" strokeWidth="1.5" /><text x={x} y={y + 3.5} textAnchor="middle" fontSize="9" fill="#8A93A5" fontFamily="Open Sans,Arial">{d}</text></g>;
                const r = 12 + 12 * Math.sqrt(l.length / Math.max(1, ...idf.map(([, k]) => k.length)));
                return (
                  <g key={d} className="carte-pt" filter="url(#carte-ombre)">
                    <title>{`${label(d)} · ${l.length} site${l.length > 1 ? "s" : ""} : ${villes(l)}`}</title>
                    <circle cx={x} cy={y} r={r} fill="url(#carte-bulle)" stroke="#fff" strokeWidth="2.5" />
                    <text x={x} y={y + 5} textAnchor="middle" fill="#fff" fontFamily="Raleway,Arial" fontWeight="800" fontSize={r > 22 ? 17 : 14}>{l.length}</text>
                    <text x={x} y={y + r + 11} textAnchor="middle" fontSize="9.5" fill="#30395C" fontFamily="Open Sans,Arial" fontWeight="600">{NOMS[d]}</text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>

      {(horsMetro.length > 0 || sansCode.length > 0) && (
        <div className="chips-dept" style={{ marginTop: 10 }}>
          {horsMetro.map(([d, l]) => <span key={d} className="tag" title={villes(l)}>{NOMS[d] ?? d} · {l.length}</span>)}
          {sansCode.length > 0 && <span className="tag warn" title={sansCode.map((x) => x.nom).join(", ")}>Sans code postal valide · {sansCode.length}</span>}
        </div>
      )}
    </div>
  );
}
