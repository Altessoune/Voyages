// Montants, devises et partage des frais. Calculs en unités entières (centimes) pour que les comptes tombent toujours juste.
export const DEVISES = ['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'AED', 'ALL', 'ARS', 'AUD', 'BAM', 'BGN', 'BRL', 'CLP', 'CNY', 'COP', 'CRC', 'CUP', 'CVE', 'CZK', 'DKK', 'DOP', 'DZD', 'EGP', 'GEL', 'HKD', 'HUF', 'IDR', 'ILS', 'INR', 'ISK', 'JOD', 'JPY', 'KES', 'KHR', 'KRW', 'LAK', 'LKR', 'MAD', 'MGA', 'MUR', 'MXN', 'MYR', 'NAD', 'NOK', 'NPR', 'NZD', 'OMR', 'PEN', 'PHP', 'PLN', 'QAR', 'RON', 'RSD', 'SEK', 'SGD', 'THB', 'TND', 'TRY', 'TWD', 'TZS', 'UYU', 'VND', 'XAF', 'XOF', 'XPF', 'ZAR'];
const noms = new Intl.DisplayNames('fr', { type: 'currency' });
export const nomDevise = d => `${d} – ${noms.of(d)}`;
const formats = new Map();
const format = d => { if (!formats.has(d)) formats.set(d, new Intl.NumberFormat('fr-FR', { style: 'currency', currency: d })); return formats.get(d); };
export const montrer = (n, d) => format(d).format(n);
export const unites = d => 10 ** format(d).resolvedOptions().maximumFractionDigits;
// « 1 234,50 », « 1.234,50 » ou « 12.5 » ; null si ce n'est pas un nombre positif.
export function lireNombre(texte) {
  let t = String(texte ?? '').replace(/[\s\u00a0\u202f’']/g, '').replace(/[€$£]/g, '');
  const v = t.lastIndexOf(','), p = t.lastIndexOf('.');
  if (v >= 0 && p >= 0) t = t.replaceAll(v > p ? '.' : ',', '');
  t = t.replace(',', '.');
  return /^(\d+\.?\d*|\.\d+)$/.test(t) && +t > 0 ? +t : null;
}
export const enDevise = (d, devise) => Math.round(d.montant * d.taux * unites(devise));

export const CATEGORIES = { transport: 'Transport', hebergement: 'Hébergement', repas: 'Repas', activites: 'Activités', achats: 'Achats', autre: 'Autre' };
export const depensees = l => l.filter(d => d.categorie !== 'remboursement');
export const total = (l, devise) => depensees(l).reduce((s, d) => s + enDevise(d, devise), 0);

// Parts égales ; les centimes restants vont à quelques personnes, toujours les mêmes d'un appareil à l'autre.
export function repartir(somme, parts) {
  const l = [...new Set(parts)].sort(), base = Math.floor(somme / l.length), reste = somme - base * l.length;
  return new Map(l.map((p, i) => [p, base + ((i - somme % l.length + l.length) % l.length < reste ? 1 : 0)]));
}
// Positif : on lui doit de l'argent. Négatif : il en doit.
export function soldes(depenses, devise) {
  const s = new Map(), ajouter = (p, n) => s.set(p, (s.get(p) || 0) + n);
  for (const d of depenses) {
    const n = enDevise(d, devise);
    ajouter(d.payeur, n);
    for (const [p, part] of repartir(n, d.parts)) ajouter(p, -part);
  }
  return s;
}
// Peu de virements : le plus gros débiteur paie le plus gros créancier, et ainsi de suite.
export function reglements(s) {
  const tri = l => l.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const doivent = tri([...s].filter(([, n]) => n < 0).map(([p, n]) => [p, -n])), attendent = tri([...s].filter(([, n]) => n > 0)), l = [];
  while (doivent.length && attendent.length) {
    const [a, b] = [doivent[0], attendent[0]], n = Math.min(a[1], b[1]);
    l.push({ de: a[0], a: b[0], somme: n });
    a[1] -= n; b[1] -= n;
    if (!a[1]) doivent.shift(); if (!b[1]) attendent.shift();
    tri(doivent); tri(attendent);
  }
  return l;
}
