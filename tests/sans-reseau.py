"""Parcours complet dans un vrai navigateur, puis coupure totale : serveur arrêté et Internet bloqué. Usage : sans-reseau.py <edge|chrome> <dossier des captures>"""
import io, os, subprocess, sys, tempfile, time
sys.stdout.reconfigure(encoding='utf-8')
from pilote import Navigateur
ICI = os.path.dirname(os.path.abspath(__file__)); nom, sortie = sys.argv[1:3]
exe = {'edge': r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe', 'chrome': r'C:\Program Files\Google\Chrome\Application\chrome.exe'}[nom]
port = 8098 if nom == 'edge' else 8099; url = f'http://localhost:{port}/app/'
serveur = subprocess.Popen([sys.executable, os.path.join(ICI, 'servir.py'), str(port)])
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profil:
    time.sleep(1); n = Navigateur(exe, profil, port + 1000)
    n.aller(url); n.js("localStorage.setItem('sw','1')"); n.aller(url + '?1', 6)
    print(n.js("""await import('/tests/aide-ui.js'); await ouvrir('Créer un voyage'); const L=[await remplir({titre:'Test hors-ligne',debut:'2027-05-01',fin:'2027-05-04'})];
      await ouvrir('Étape'); L.push(await remplir({recherche:'Annecy'}));
      await ouvrir('Réservation'); L.push(await remplir({type:'train',titre:'Train test',debut:'2027-05-01',heure_debut:'08:10'}));
      location.hash = location.hash.replace('itineraire','documents'); await pause(500);
      const dt=new DataTransfer(); dt.items.add(new File([await (await fetch('/tests/billet-test.pdf')).blob()],'billet.pdf')); const i=document.querySelector('.billet input'); i.files=dt.files; i.dispatchEvent(new Event('change'));
      await attendre(()=>D().open&&D().querySelector('.pied'),'doc'); L.push(await remplir());
      location.hash = location.hash.replace('documents','itineraire'); await pause(500);
      await ouvrir('Préparer hors-ligne'); D().querySelector('.principal').click(); for(let k=0;k<1800&&D().open;k++) await pause(50);
      L.push(document.querySelector('#message').textContent, !!navigator.serviceWorker.controller, (await (await caches.open('voyages-carte')).keys()).length); return L.join(' | ')"""))
    adresse = n.js('return location.href'); n.fermer(); serveur.kill(); serveur.wait()
    n = Navigateur(exe, profil, port + 1000, '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1')
    n.aller(adresse, 5); n.photo(os.path.join(sortie, nom + '-itineraire.png'))
    print('SANS RESEAU :', n.js("const e = await fetch('https://tiles.openfreemap.org/styles/bright').then(()=>'Internet joignable !','').catch(()=>'Internet bloqué'); return e + ' | ' + document.querySelector('#vue').innerText.replace(/\\s+/g,' ').slice(0,300)"))
    print(n.js("""const pause=ms=>new Promise(r=>setTimeout(r,ms)); location.hash = location.hash.replace('itineraire','documents'); await pause(500); document.querySelector('.billet .doc').click(); await pause(3000);
      const r=[...document.querySelectorAll('.pages canvas')].map(c=>c.width).join(); document.querySelector('#visionneuse').close(); await pause(300);
      document.querySelector('.recto').click(); await pause(400); document.querySelector('#dialogue [name=note]').value='Écrit sans réseau'; document.querySelector('#dialogue .principal').click(); await pause(600);
      return 'pages PDF : ' + r + ' | ' + document.querySelector('.billet .note')?.textContent"""))
    print(n.js("""const pause=ms=>new Promise(r=>setTimeout(r,ms)), b=t=>[...document.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith(t)), D=document.querySelector('#dialogue');
      location.hash = location.hash.replace('documents','depenses'); await pause(500); b('Ajouter une dépense').click(); await pause(400); D.querySelector('[name=titre]').value='Café'; D.querySelector('[name=montant]').value='3,20'; D.querySelector('.pied .principal').click(); await pause(600);
      const r=['dépense : ' + document.querySelector('.somme strong').textContent]; location.hash = location.hash.replace('depenses','bagages'); await pause(400); b('Partir').click(); await pause(700); r.push('bagages : ' + document.querySelectorAll('.rayon li').length); return r.join(' | ')"""))
    n.fermer()
