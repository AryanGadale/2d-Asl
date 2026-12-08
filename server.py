import http.server
import json
import os
import sqlite3
import urllib.parse

PORT = 8000
DB_PATH = "signs_2d.db"


class SignHandler(http.server.SimpleHTTPRequestHandler):
    def send_json(self, payload, status=200):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/vocab":
            conn = sqlite3.connect(DB_PATH)
            words = [row[0] for row in conn.execute("SELECT word FROM signs ORDER BY word")]
            conn.close()
            self.send_json({"count": len(words), "words": words})
            return

        if path.startswith("/api/sign/"):
            word = urllib.parse.unquote(path[len("/api/sign/"):]).strip().lower()
            conn = sqlite3.connect(DB_PATH)
            row = conn.execute("SELECT data FROM signs WHERE word = ?", (word,)).fetchone()
            conn.close()
            if row:
                raw = row[0].encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)
            else:
                self.send_json({"error": "not found"}, status=404)
            return

        super().do_GET()


if __name__ == "__main__":
    if not os.path.exists(DB_PATH):
        print("ERROR: Run 'python build_2d_db.py' first to create signs_2d.db!")
        exit(1)
    print(f"2D Sign Assistant running at http://localhost:{PORT}")
    http.server.ThreadingHTTPServer(("0.0.0.0", PORT), SignHandler).serve_forever()