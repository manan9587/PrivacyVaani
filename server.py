"""PrivacyVaani server. Python standard library only.

Serves the static app from site/ and one small speech API:
  GET  /api/status        is a speech key configured?
  POST /api/stt?lang=..   a short audio clip in, its transcript out (Google Gemini)

The key is read from the GEMINI_API_KEY environment variable (or a local .env file).
It is never sent to the browser. Audio and transcripts are never written to disk or logged.
Without a key the app still runs and the browser's own speech recognition is used.
"""
import base64
import json
import os
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SITE = ROOT / "site"


def load_env(path=ROOT / ".env"):
    """Read KEY=value lines from .env for local runs. Real environment variables win."""
    if not path.is_file():
        return
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            name, value = line.split("=", 1)
            os.environ.setdefault(name.strip(), value.strip().strip('"').strip("'"))


load_env()

PLACEHOLDER = "your-key-here"  # the value in .env.example


def setting(name, default=""):
    """An environment variable. Empty, or the example placeholder, counts as not set."""
    value = os.environ.get(name, "").strip()
    return default if value in ("", PLACEHOLDER) else value


API_KEY = setting("GEMINI_API_KEY")
BASE_URL = setting("GEMINI_BASE_URL", "https://generativelanguage.googleapis.com/v1beta").rstrip("/")
STT_MODEL = setting("STT_MODEL", "gemini-3.5-transcribe")
PORT = int(setting("PORT", "8080"))
DAILY_LIMIT = int(setting("VOICE_DAILY_LIMIT", "100"))
MINUTE_LIMIT = int(setting("VOICE_MINUTE_LIMIT", "10"))
MAX_AUDIO_BYTES = 1_500_000  # the app stops at 60 seconds; this leaves room for any browser's bitrate

LANGUAGES = {"en-IN", "gu-IN", "hi-IN", "mr-IN", "kn-IN"}
AUDIO_TYPES = {
    "audio/webm": "audio/webm",
    "audio/ogg": "audio/ogg",
    "audio/mp4": "audio/m4a",
    "audio/m4a": "audio/m4a",
    "audio/wav": "audio/wav",
    "audio/mpeg": "audio/mp3",
}
# Work words that hospital staff say in English inside any of these languages.
VOCABULARY = [
    "H1 register", "Schedule H1", "prescription", "discharge summary", "case file", "OPD", "TPA",
    "ABHA", "insurance", "claim", "lab report", "WhatsApp", "backup", "server", "vendor", "register",
    "almirah", "cupboard", "record room", "MRD", "UHID", "Aadhaar", "cloud",
]


class Budget:
    """Caps calls per minute and per day so a public link cannot drain the speech credit unnoticed."""

    def __init__(self, per_minute, per_day):
        self.per_minute, self.per_day = per_minute, per_day
        self.recent, self.day, self.used = [], None, 0
        self.lock = threading.Lock()

    def take(self, now=None):
        now = now or time.time()
        with self.lock:
            today = int(now // 86400)
            if today != self.day:
                self.day, self.used = today, 0
            self.recent = [stamp for stamp in self.recent if now - stamp < 60]
            if self.used >= self.per_day or len(self.recent) >= self.per_minute:
                return False
            self.used += 1
            self.recent.append(now)
            return True


budget = Budget(MINUTE_LIMIT, DAILY_LIMIT)


def transcript_from(reply):
    """Pull the transcript out of a Gemini interactions reply."""
    texts = [
        part.get("text", "")
        for step in reply.get("steps", []) if step.get("type") == "model_output"
        for part in step.get("content", []) if part.get("type") == "text"
    ]
    if not texts and reply.get("output_text"):
        texts = [reply["output_text"]]
    return " ".join(text.strip() for text in texts if text).strip()


def transcribe(audio, mime_type, language):
    body = {
        "model": STT_MODEL,
        "input": [{"type": "audio", "data": base64.b64encode(audio).decode("ascii"), "mime_type": mime_type}],
        "generation_config": {
            "transcription_config": {"language_codes": [language], "custom_vocabulary": VOCABULARY}
        },
    }
    request = urllib.request.Request(
        BASE_URL + "/interactions",
        data=json.dumps(body).encode("utf-8"),
        headers={"x-goog-api-key": API_KEY, "Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return transcript_from(json.loads(response.read().decode("utf-8")))


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {
        ".html": "text/html; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".mjs": "text/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".mp3": "audio/mpeg",
        ".svg": "image/svg+xml",
        ".csv": "text/csv; charset=utf-8",
        "": "application/octet-stream",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    timeout = 30  # seconds: an upload that never arrives is dropped

    def path_only(self):
        """The path without the query, or None for an address that cannot be read."""
        try:
            path = urllib.parse.urlparse(self.path).path
        except ValueError:
            return None
        return None if "%00" in path or "\x00" in path else path

    def list_directory(self, path):
        self.send_error(404)

    def send_json(self, status, payload):
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = self.path_only()
        if path is None:
            return self.send_json(400, {"error": "bad address"})
        if path == "/api/status":
            return self.send_json(200, {"stt": bool(API_KEY), "message": "ready" if API_KEY else "key not set"})
        return super().do_GET()

    def do_POST(self):
        url = urllib.parse.urlparse(self.path)
        if url.path != "/api/stt":
            return self.send_json(404, {"error": "not found"})
        # Read the body first, so every reply below leaves the connection clean.
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0 or length > MAX_AUDIO_BYTES:
            self.close_connection = True
            return self.send_json(413, {"error": "audio clip is empty or too long"})
        audio = self.rfile.read(length)

        origin = self.headers.get("Origin")
        if origin and urllib.parse.urlparse(origin).netloc != self.headers.get("Host"):
            return self.send_json(403, {"error": "wrong origin"})
        if not API_KEY:
            return self.send_json(503, {"error": "key not set"})
        mime_type = AUDIO_TYPES.get(self.headers.get("Content-Type", "").split(";")[0].strip().lower())
        if not mime_type:
            return self.send_json(415, {"error": "unsupported audio type"})
        language = urllib.parse.parse_qs(url.query).get("lang", [""])[0]
        if language not in LANGUAGES:
            return self.send_json(400, {"error": "unsupported language"})
        if not budget.take():
            return self.send_json(429, {"error": "speech limit reached, try again later"})
        try:
            return self.send_json(200, {"text": transcribe(audio, mime_type, language)})
        except urllib.error.HTTPError as error:
            print(f"speech service {error.code}", file=sys.stderr)  # status only, never the reply
            return self.send_json(502, {"error": "speech service error", "status": error.code})
        except Exception as error:  # network trouble or an unexpected reply; never crash the app
            print(f"speech service unreachable: {type(error).__name__}", file=sys.stderr)
            return self.send_json(502, {"error": "speech service unreachable"})

    def log_request(self, code="-", size="-"):
        # Method, path without the query, and status. Never a body.
        sys.stderr.write("%s %s %s\n" % (self.command, self.path_only() or "(bad address)", int(code)))

    def log_error(self, template, *args):
        pass  # log_request already records the status


class Server(ThreadingHTTPServer):
    # On Windows "reuse" lets a second copy start on a port already served, and requests go to either one.
    allow_reuse_address = os.name != "nt"
    request_queue_size = 64  # a browser opens many connections at once


def main():
    try:
        server = Server(("0.0.0.0", PORT), Handler)
    except OSError:
        sys.exit(f"Port {PORT} is already in use. Close the other copy, or set PORT to another number.")
    print(f"PrivacyVaani on http://localhost:{PORT}")
    print("Speech service: " + ("Gemini ready" if API_KEY else "key not set, using the browser's speech"))
    sys.stdout.flush()
    server.serve_forever()


if __name__ == "__main__":
    main()
