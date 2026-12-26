#!/usr/bin/env python3
"""Server locale della tombola: pagine, lettura delle foto e archivio delle cartelle."""
import json, os, secrets, socket, subprocess, sys, tempfile, threading, time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

QUI = Path(__file__).resolve().parent
DATI = Path(os.environ.get("TOMBOLA_DATI") or Path.home() / "Library/Application Support/Tombola di Natale")
ARCHIVIO = DATI / "cartelle.json"
PORTA = int(sys.argv[1]) if len(sys.argv) > 1 else 8777

COMANDI = {"avanti", "ripeti", "pausa", "continua", "modo", "vinto", "finisci"}
coda, stato, visto, sbagli = [], {}, 0.0, {}
novita = threading.Condition()


def chiave():
    """Codice del telecomando: resta lo stesso tra un avvio e l'altro."""
    f = DATI / "chiave-telecomando"
    if not f.exists():
        DATI.mkdir(parents=True, exist_ok=True)
        f.write_text(f"{secrets.randbelow(10**6):06d}")
    return f.read_text().strip()


def indirizzo():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))  # non invia nulla: serve solo a sapere l'indirizzo sulla rete di casa
        return s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()


def url_telefono():
    ip = indirizzo()
    return f"http://{ip}:{PORTA}/t?k={chiave()}" if ip else None


class Gestore(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def rispondi(self, codice, dati):
        corpo = json.dumps(dati).encode()
        self.send_response(codice)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)

    def fidato(self):
        # solo la pagina della tombola: l'intestazione speciale blocca le richieste di altri siti
        host = self.headers.get("Host", "").split(":")[0]
        return host in ("localhost", "127.0.0.1") and self.headers.get("X-Tombola") == "1"

    def corpo(self):
        n = int(self.headers.get("Content-Length", 0))
        if n > 40_000_000:
            raise ValueError("file troppo grande")
        return self.rfile.read(n)

    def locale(self):
        return self.client_address[0] == "127.0.0.1"

    def telefono(self):
        """Controlla il codice; dopo troppi errori l'indirizzo viene bloccato."""
        ip = self.client_address[0]
        k = parse_qs(urlsplit(self.path).query).get("k", [""])[0]
        if sbagli.get(ip, 0) < 30 and secrets.compare_digest(k.encode(), chiave().encode()):
            return True
        sbagli[ip] = sbagli.get(ip, 0) + 1
        return False

    def manda(self, tipo, corpo):
        self.send_response(200)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(corpo)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(corpo)

    def do_HEAD(self):
        if self.locale():
            return super().do_HEAD()
        self.send_error(403)

    def do_GET(self):
        via = urlsplit(self.path).path
        # dalla rete di casa si vede solo il telecomando
        if via == "/t":
            return self.manda("text/html; charset=utf-8", (QUI / "telecomando.html").read_bytes())
        if via == "/collegamento.js":
            return self.manda("text/javascript; charset=utf-8", (QUI / "collegamento.js").read_bytes())
        if via == "/api/telefono/stato":
            if not self.telefono():
                return self.rispondi(403, {})
            return self.rispondi(200, {**stato, "collegato": time.time() - visto < 4})
        if not self.locale():
            return self.rispondi(403, {})
        if via == "/api/qr":
            if self.headers.get("Host", "").split(":")[0] not in ("localhost", "127.0.0.1") or not url_telefono():
                return self.rispondi(403, {})
            r = subprocess.run([str(QUI / "ocr"), "--qr", url_telefono()], capture_output=True, timeout=20)
            return self.manda("image/png", r.stdout)
        if via in ("/api/telecomando", "/api/comandi"):
            if not self.fidato():
                return self.rispondi(403, {})
            if via == "/api/telecomando":
                return self.rispondi(200, {"url": url_telefono()})
            # attesa lunga: la pagina riceve il comando appena arriva
            with novita:
                novita.wait_for(lambda: coda, timeout=20)
                nuovi = [c for c, t in coda if time.time() - t < 5]
                coda.clear()
            return self.rispondi(200, nuovi)
        if self.path != "/api/archivio":
            return super().do_GET()
        if not self.fidato():
            return self.rispondi(403, {})
        self.rispondi(200, json.loads(ARCHIVIO.read_text()) if ARCHIVIO.exists() else {})

    def do_POST(self):
        global stato, visto
        if urlsplit(self.path).path == "/api/telefono/comando":
            c = parse_qs(urlsplit(self.path).query).get("c", [""])[0]
            if not self.telefono() or c not in COMANDI:
                return self.rispondi(403, {})
            with novita:
                coda.append((c, time.time()))
                novita.notify_all()
            return self.rispondi(200, {"ok": True})
        if not self.locale() or not self.fidato():
            return self.rispondi(403, {})
        try:
            if self.path == "/api/stato":
                stato, visto = json.loads(self.corpo()), time.time()
                return self.rispondi(200, {"ok": True})
            if self.path == "/api/archivio":
                dati = json.loads(self.corpo())
                DATI.mkdir(parents=True, exist_ok=True)
                if ARCHIVIO.exists():  # copia di sicurezza della versione precedente
                    (DATI / "cartelle.backup.json").write_bytes(ARCHIVIO.read_bytes())
                tmp = DATI / "cartelle.tmp"
                tmp.write_text(json.dumps(dati, indent=1))
                tmp.replace(ARCHIVIO)
                return self.rispondi(200, {"ok": True})
            if self.path == "/api/ocr":
                with tempfile.NamedTemporaryFile(suffix=".img") as f:
                    f.write(self.corpo())
                    f.flush()
                    r = subprocess.run([str(QUI / "ocr"), f.name], capture_output=True, timeout=90, check=True)
                return self.rispondi(200, json.loads(r.stdout))
        except Exception as e:
            return self.rispondi(500, {"errore": str(e)})
        self.rispondi(404, {})


ThreadingHTTPServer(("0.0.0.0", PORTA), partial(Gestore, directory=str(QUI))).serve_forever()
