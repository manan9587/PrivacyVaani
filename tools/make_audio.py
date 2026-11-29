"""Record every spoken line once with Gemini text to speech, so the app sounds the same on every device.

  python tools/make_audio.py            all languages, only lines that are new or reworded
  python tools/make_audio.py gu hi      only these languages
  python tools/make_audio.py --check    record one line and transcribe it back, to test the key

Needs GEMINI_API_KEY (environment or .env), Node.js to read the question pack, and ffmpeg for MP3.
Only the fixed question wording is sent. No user data is involved.
"""
import base64
import json
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import server  # noqa: E402  reuses the same key loading, base URL and transcription call

AUDIO = ROOT / "site" / "audio"
TTS_MODEL = "gemini-3.8-flash-lite-tts"
VOICE = "Kore"
SECONDS_BETWEEN = 7  # the text to speech model allows 10 requests a minute: stay under it, retries too
last_request = 0.0


def pack_lines():
    script = ("import('./site/pack.mjs').then(p=>process.stdout.write(JSON.stringify("
              "Object.fromEntries(Object.keys(p.languages).map(l=>[l,p.spokenLines(l)])))))")
    result = subprocess.run(["node", "-e", script], cwd=ROOT, capture_output=True, check=True)
    return json.loads(result.stdout.decode("utf-8"))


def pace():
    """Wait until another request is within the per minute limit."""
    global last_request
    wait = last_request + SECONDS_BETWEEN - time.monotonic()
    if last_request and wait > 0:
        time.sleep(wait)
    last_request = time.monotonic()


def speak(text):
    """Return WAV bytes for the text."""
    body = {
        "model": TTS_MODEL,
        "input": [{"type": "user_input", "content": [{"type": "text", "text": text}]}],
        "response_format": {"type": "audio"},
        "generation_config": {"speech_config": [{"voice": VOICE}]},
    }
    request = urllib.request.Request(
        server.BASE_URL + "/interactions",
        data=json.dumps(body).encode("utf-8"),
        headers={"x-goog-api-key": server.API_KEY, "Content-Type": "application/json"},
        method="POST",
    )
    for attempt in range(1, 6):
        pace()
        try:
            with urllib.request.urlopen(request, timeout=90) as response:
                reply = json.loads(response.read().decode("utf-8"))
            break
        except urllib.error.HTTPError as error:
            if error.code != 429 or attempt == 5:
                raise  # a daily limit: run again later, finished lines are not repeated
            print("rate limited, waiting 35 seconds", flush=True)
            time.sleep(35)
        except (urllib.error.URLError, ConnectionError, TimeoutError):
            if attempt == 5:
                raise
            print("connection dropped, retrying", flush=True)
            time.sleep(5)
    parts = [
        part["data"]
        for step in reply.get("steps", []) if step.get("type") == "model_output"
        for part in step.get("content", []) if part.get("type") == "audio"
    ]
    if not parts:
        raise RuntimeError("No audio in the reply: " + json.dumps(reply)[:300])
    return base64.b64decode(parts[-1])


def to_mp3(wav, target):
    subprocess.run(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", "pipe:0",
         "-ac", "1", "-ar", "24000", "-b:a", "48k", str(target)],
        input=wav, check=True,
    )


def check_key():
    text = "હોસ્પિટલમાં કામ કરતા કરતા જવાબ આપો."
    wav = speak(text)
    print(f"Speech out works: {len(wav)} bytes")
    print("Sent    :", text)
    print("Heard as:", server.transcribe(wav, "audio/wav", "gu-IN"))


def main(args):
    if not server.API_KEY:
        sys.exit("GEMINI_API_KEY is not set. Add it to .env first.")
    if "--check" in args:
        return check_key()
    lines = pack_lines()
    manifest_path = AUDIO / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {}
    for language in args or list(lines):
        folder = AUDIO / language
        folder.mkdir(parents=True, exist_ok=True)
        done = manifest.setdefault(language, {})
        for key, text in lines[language].items():
            target = folder / f"{key}.mp3"
            if done.get(key) == text and target.exists():
                continue
            to_mp3(speak(text.replace("PrivacyVaani", "Privacy Vaani")), target)  # said as two words
            done[key] = text  # the app plays a clip only while the wording still matches
            manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n",
                                     encoding="utf-8", newline="\n")
            print(language, key, "ok", flush=True)
    total = sum(f.stat().st_size for f in AUDIO.rglob("*.mp3"))
    print(f"Done. {total / 1_000_000:.1f} MB of audio.")


if __name__ == "__main__":
    try:
        main(sys.argv[1:])
    except urllib.error.HTTPError as error:
        sys.exit(f"Speech service {error.code}: {error.read().decode('utf-8', 'replace')[:400]}")
