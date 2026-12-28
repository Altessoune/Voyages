"""Pilote Edge ou Chrome (profil jetable) par le protocole DevTools, sans dépendance. Sert au test « vraiment sans réseau »."""
import base64, json, os, socket, struct, subprocess, time, urllib.request
class Navigateur:
    def __init__(self, exe, profil, port, *options):
        self.p = subprocess.Popen([exe, '--headless=new', f'--remote-debugging-port={port}', f'--user-data-dir={profil}', '--no-first-run', '--window-size=1200,800', '--enable-unsafe-swiftshader', *options, 'about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            try: cible = next(t for t in json.load(urllib.request.urlopen(f'http://127.0.0.1:{port}/json')) if t['type'] == 'page'); break
            except Exception: time.sleep(.1)
        self.s = socket.create_connection(('127.0.0.1', port), timeout=120); self.f = self.s.makefile('rb')
        self.s.sendall(f"GET {cible['webSocketDebuggerUrl'].split(str(port), 1)[1]} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {base64.b64encode(os.urandom(16)).decode()}\r\nSec-WebSocket-Version: 13\r\n\r\n".encode())
        while self.f.readline().strip(): pass
        self.n = 0; self.cmd('Page.enable')
    def cmd(self, methode, **params):
        self.n += 1; d = json.dumps({'id': self.n, 'method': methode, 'params': params}).encode(); m = os.urandom(4)
        t = bytes([0x81, 0x80 | len(d)]) if len(d) < 126 else bytes([0x81, 0xFE]) + struct.pack('>H', len(d)) if len(d) < 65536 else bytes([0x81, 0xFF]) + struct.pack('>Q', len(d))
        self.s.sendall(t + m + bytes(c ^ m[i % 4] for i, c in enumerate(d)))
        while True:
            tout = b''
            while True:
                a, b = self.f.read(2); l = b & 127
                if l == 126: l = struct.unpack('>H', self.f.read(2))[0]
                elif l == 127: l = struct.unpack('>Q', self.f.read(8))[0]
                tout += self.f.read(l)
                if a & 0x80: break
            r = json.loads(tout)
            if r.get('id') == self.n: return r.get('result', r)
    def js(self, code):
        r = self.cmd('Runtime.evaluate', expression='(async()=>{' + code + '})()', awaitPromise=True, returnByValue=True)
        if 'exceptionDetails' in r: raise RuntimeError(r['exceptionDetails'].get('exception', {}).get('description'))
        return r['result'].get('value')
    def aller(self, url, attente=2): self.cmd('Page.navigate', url=url); time.sleep(attente)
    def photo(self, fichier): open(fichier, 'wb').write(base64.b64decode(self.cmd('Page.captureScreenshot', format='png')['data']))
    def fermer(self):
        try: self.cmd('Browser.close')
        except Exception: pass
        self.p.wait(20)
