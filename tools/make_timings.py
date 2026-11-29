"""Find when each word of the spoken instructions is said, so the app can highlight it.

  python tools/make_timings.py          every language
  python tools/make_timings.py en gu    only these

Needs GEMINI_API_KEY and Node.js. Each recording is transcribed once with word timestamps; the times are then
matched to the words on screen. Only the fixed instruction recordings are sent.
"""
import base64
import difflib
import json
import re
import subprocess
import sys
import time
import unicodedata
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import server  # noqa: E402  the same key loading and address as the app

TARGET = ROOT / "site" / "timings.mjs"
SECONDS_BETWEEN = 7  # the speech to text model allows 10 requests a minute


def pack_lines():
    script = ("import('./site/pack.mjs').then(p=>process.stdout.write(JSON.stringify("
              "Object.fromEntries(Object.keys(p.languages).map(l=>[l,[p.spokenLines(l).welcome,p.languages[l].locale]])))))")
    result = subprocess.run(["node", "-e", script], cwd=ROOT, capture_output=True, check=True)
    return json.loads(result.stdout.decode("utf-8"))


def heard_words(clip, locale):
    """[(word, start seconds, end seconds)] as the speech service heard them."""
    body = {
        "model": server.STT_MODEL,
        "input": [{"type": "audio", "data": base64.b64encode(clip).decode("ascii"), "mime_type": "audio/mp3"}],
        "generation_config": {"transcription_config": {
            "language_codes": [locale], "mode": {"type": "verbatim", "timestamp_granularities": ["word"]}}},
    }
    request = urllib.request.Request(
        server.BASE_URL + "/interactions", data=json.dumps(body).encode("utf-8"),
        headers={"x-goog-api-key": server.API_KEY, "Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(request, timeout=90) as response:
        reply = json.loads(response.read().decode("utf-8"))
    seconds = lambda value: float(str(value).rstrip("s"))
    return [
        (note.get("text", ""), seconds(note["start_offset"]), seconds(note["end_offset"]))
        for step in reply.get("steps", []) for part in step.get("content", [])
        for note in part.get("annotations", []) if note.get("type") == "word_info"
    ]


def plain(word):
    """Letters only, so that spelling details do not stop two forms of a word from matching."""
    word = unicodedata.normalize("NFD", word.lower())
    return "".join(c for c in word if unicodedata.category(c)[0] in "LMN" and c not in "़‌‍")


def likeness(a, b):
    a, b = plain(a), plain(b)
    if a and a == b:
        return 2.0
    return 1.0 if a and b and difflib.SequenceMatcher(None, a, b).ratio() >= 0.6 else -1.0


def starts_for(shown, heard, length):
    """A start time for every word on screen: matched words take the heard time, the rest are shared out between."""
    n, m = len(shown), len(heard)
    score = [[0.0] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        score[i][0] = -i
    for j in range(1, m + 1):
        score[0][j] = -j
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            score[i][j] = max(score[i - 1][j - 1] + likeness(shown[i - 1], heard[j - 1][0]),
                              score[i - 1][j] - 1, score[i][j - 1] - 1)
    anchors = {}
    i, j = n, m
    while i and j:
        value = likeness(shown[i - 1], heard[j - 1][0])
        if score[i][j] == score[i - 1][j - 1] + value:
            if value > 0:
                anchors[i - 1] = (heard[j - 1][1], heard[j - 1][2])
            i, j = i - 1, j - 1
        elif score[i][j] == score[i - 1][j] - 1:
            i -= 1
        else:
            j -= 1
    starts = [None] * n
    for index, (start, _) in anchors.items():
        starts[index] = start
    index = 0
    while index < n:
        if starts[index] is not None:
            index += 1
            continue
        last = index
        while last < n and starts[last] is None:
            last += 1
        from_time = anchors[index - 1][1] if index else 0.0
        to_time = starts[last] if last < n else length
        weights = [len(plain(shown[k])) or 1 for k in range(index, last)]
        passed = 0
        for offset, k in enumerate(range(index, last)):
            starts[k] = from_time + (to_time - from_time) * passed / sum(weights)
            passed += weights[offset]
        index = last
    for k in range(1, n):
        starts[k] = max(starts[k], starts[k - 1])
    return [round(value, 2) for value in starts], len(anchors)


def main(args):
    if not server.API_KEY:
        sys.exit("GEMINI_API_KEY is not set. Add it to .env first.")
    done = {}
    if TARGET.exists():
        done = json.loads(re.search(r"export const timings = (\{.*\});", TARGET.read_text(encoding="utf-8"), re.S).group(1))
    for number, (language, (text, locale)) in enumerate(pack_lines().items()):
        if args and language not in args:
            continue
        if done.get(language, {}).get("text") == text and not args:
            continue
        if number:
            time.sleep(SECONDS_BETWEEN)
        clip = ROOT / "site" / "audio" / language / "welcome.mp3"
        heard = heard_words(clip.read_bytes(), locale)
        if not heard:
            sys.exit(f"{language}: no word times came back")
        shown = text.split()
        starts, matched = starts_for(shown, heard, heard[-1][2])
        done[language] = {"text": text, "starts": starts}
        TARGET.write_text(
            "// Made by tools/make_timings.py: when each word of the spoken instructions starts, in seconds.\n"
            "export const timings = " + json.dumps(done, ensure_ascii=False, separators=(",", ":")) + ";\n",
            encoding="utf-8", newline="\n")
        print(f"{language}: {len(shown)} words on screen, {len(heard)} heard, {matched} matched, "
              f"last word at {starts[-1]} s", flush=True)


if __name__ == "__main__":
    main(sys.argv[1:])
