"""Serveur local de test. /app/ : l'application ; /demo/ : la même, reliée au faux serveur partagé ; /tests/ : tests automatiques.
Pour simuler deux appareils : http://localhost:8097/demo/ et http://127.0.0.1:8097/demo/"""
import http.server, json, os, sys, threading
RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
monde, verrou = {'n': 0, 'v': None}, threading.Lock()
class S(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a): super().__init__(*a, directory=RACINE)
    def do_GET(self):
        c = self.path.split('?')[0]
        if c == '/monde': return self.repondre(monde)
        if c == '/demo/serveur.js': self.path = '/tests/demo-serveur.js'
        elif c.startswith('/demo/'): self.path = '/app/' + c[6:]
        super().do_GET()
    def do_POST(self):
        d = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        with verrou:
            bon = self.path == '/monde' and d['n'] == monde['n']
            if bon: monde.update(n=d['n'] + 1, v=d['v'])
        self.repondre({'ok': bon})
    def repondre(self, o):
        b = json.dumps(o).encode(); self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer.request_queue_size = 128 # sinon des fichiers sont refusés quand le navigateur en demande beaucoup d'un coup
http.server.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1]) if len(sys.argv) > 1 else 8097), S).serve_forever()
