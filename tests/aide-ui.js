// Aides pour piloter l'interface depuis la console du navigateur : await import('/tests/aide-ui.js')
const attendre = async (f, quoi) => { for (let i = 0; i < 200; i++) { const r = f(); if (r) return r; await new Promise(r => setTimeout(r, 50)); } throw new Error('jamais vu : ' + quoi); };
const D = () => document.getElementById('dialogue');
const pause = ms => new Promise(r => setTimeout(r, ms));
const bouton = (t, zone = document) => [...zone.querySelectorAll('button, a')].find(b => b.textContent.trim().startsWith(t) || b.getAttribute('aria-label')?.startsWith(t));
async function ouvrir(b) { (await attendre(typeof b === 'string' ? () => bouton(b, document.getElementById('vue')) : b, b)).click(); await attendre(() => D().open && D().querySelector('.pied'), 'fenêtre'); }
async function remplir(o = {}) {
  for (const [n, v] of Object.entries(o)) {
    if (n === 'recherche') { const e = D().querySelector('#champ-lieu'); e.value = v; e.dispatchEvent(new Event('input')); (await attendre(() => D().querySelector('#suggestions li'), 'suggestions')).click(); continue; }
    const e = D().querySelector(`[name=${n}]`); if (e.type === 'checkbox') e.checked = v; else e.value = v;
  }
  D().querySelector('.pied .principal').click(); await attendre(() => !D().open || D().querySelector('.erreur')?.textContent, 'fermeture'); await pause(250);
  return D().open ? D().querySelector('.erreur').textContent : 'ok';
}
Object.assign(window, { attendre, pause, bouton, ouvrir, remplir, D });
export {};
