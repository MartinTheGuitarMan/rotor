#!/usr/bin/env python3
"""Serve Rotor from your own computer, with a local model behind it.

    python3 serve.py                                     Rotor and LM Studio
    python3 serve.py --ai http://localhost:11434/v1      Rotor and Ollama
    python3 serve.py --ai http://localhost:8080/v1 --port 8000   llama-server

Open http://localhost:8000 on the same computer. The page finds the model by
itself. Nothing to install, and nothing leaves the computer.
"""
import argparse
import json
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PAGES = {"/", "/index.html", "/style.css", "/core.js", "/ai.js", "/pack.js", "/qr.js", "/scan.js", "/vendor/jsqr.js", "/app.js", "/sw.js",
         "/icon.png", "/manifest.webmanifest"} | {"/fonts/" + f.name for f in (ROOT / "fonts").glob("*.woff2")}


class Handler(SimpleHTTPRequestHandler):
    ai = ""
    think = False

    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(ROOT), **k)

    def do_HEAD(self):
        self.send_error(405)

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/v1/models":
            self.forward("/models")
        elif path in PAGES:
            super().do_GET()
        else:
            self.send_error(404)

    def do_POST(self):
        # Requiring JSON stops other websites from using your model through this server
        if self.path != "/v1/chat/completions" or self.headers.get("Content-Type") != "application/json":
            return self.send_error(404)
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
        if not self.think:
            body["chat_template_kwargs"] = {"enable_thinking": False}
        self.forward("/chat/completions", json.dumps(body).encode())

    def forward(self, path, data=None):
        req = urllib.request.Request(self.ai + path, data, {"Content-Type": "application/json"})
        try:
            up = urllib.request.urlopen(req, timeout=900)
        except urllib.error.HTTPError as e:
            return self.send_error(e.code)
        except OSError:
            return self.send_error(502, "No model server at " + self.ai)
        with up:
            self.send_response(200)
            self.send_header("Content-Type", up.headers.get("Content-Type", "application/json"))
            self.end_headers()
            try:
                while chunk := up.read1(4096):
                    self.wfile.write(chunk)
                    self.wfile.flush()
            except OSError:
                pass  # the page pressed Stop


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--ai", default="http://localhost:1234/v1", help="address of the model server")
    p.add_argument("--port", type=int, default=8000)
    p.add_argument("--think", action="store_true", help="let the model think first (slower)")
    a = p.parse_args()
    Handler.ai, Handler.think = a.ai.rstrip("/"), a.think
    print(f"Rotor: http://localhost:{a.port}   model server: {Handler.ai}")
    try:
        ThreadingHTTPServer(("127.0.0.1", a.port), Handler).serve_forever()
    except KeyboardInterrupt:
        pass
