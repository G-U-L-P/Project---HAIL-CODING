"""G.U.L.P - Project Hail Coding. Local server. Run with start.bat."""
import json, re, time, socket, threading, webbrowser
from pathlib import Path
import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import StreamingResponse, FileResponse
from fastapi.staticfiles import StaticFiles

ROOT = Path(__file__).parent
CHATS, CTX, FILT, CONF, HAND = (ROOT / n for n in ("chats", "context", "filters", "config", "handoffs"))
DERIV = CTX / "derivative"
for d in (CHATS, CTX, FILT, CONF, HAND, DERIV):
    d.mkdir(exist_ok=True)
CUSTOM = ROOT / "Custom API keys.txt"
if not CUSTOM.exists():
    CUSTOM.write_text(
        "# Add your own AIs here. One block per AI, separated by a blank line.\n"
        "# URL and MODEL are optional. Without URL, the OpenAI address is used.\n"
        "# Any service that speaks the OpenAI chat format works.\n\n"
        "# API KEY : paste-your-key-here\n# NAME : My AI\n# URL : https://example.com/v1\n# MODEL : model-name\n",
        encoding="utf-8")

DEFAULTS = {"theme": "abyss", "glass": 80, "bg": "living", "bg_opacity": 0.6, "anim": True, "idle_save": False,
            "idle_seconds": 10, "lan": False, "max_tokens": 4096, "bg_provider": "", "bg_model": ""}
BASE_FILTERS = [
    {"id": "f1", "name": "First person", "text": "Write in the first person (I/we)."},
    {"id": "f2", "name": "Past tense", "text": "Write in the past tense."},
    {"id": "f3", "name": "Show, don't tell", "text": "Show emotion through action and detail instead of naming it."},
]
MODELS = {"anthropic": ["claude-sonnet-5-5", "claude-opus-5-5", "claude-haiku-5-5"],
          "openai": ["gpt-4o", "gpt-4o-mini"]}
THEMES = CONF / "themes.json"
PRESET_THEMES = [
    {"id": "abyss", "name": "Abyss", "bg": "#060c18", "bg2": "#060c18", "grad": False, "angle": 160, "panel": "#0d1a2d", "ink": "#e6eef7", "ice": "#7fe0ee", "amber": "#ffb347"},
    {"id": "daylight", "name": "Daylight", "bg": "#e8f0f6", "bg2": "#e8f0f6", "grad": False, "angle": 160, "panel": "#ffffff", "ink": "#10223a", "ice": "#0a7f94", "amber": "#c46a00"},
    {"id": "ember", "name": "Ember", "bg": "#1b0a06", "bg2": "#07050f", "grad": True, "angle": 160, "panel": "#241008", "ink": "#fbeee2", "ice": "#ff8a5c", "amber": "#ffd166"},
    {"id": "aurora", "name": "Aurora", "bg": "#04141a", "bg2": "#1a0a2e", "grad": True, "angle": 150, "panel": "#0b1f2a", "ink": "#e6fff6", "ice": "#5cf2c0", "amber": "#b78cff"},
    {"id": "rosedusk", "name": "Rose dusk", "bg": "#2a1020", "bg2": "#0e0a1a", "grad": True, "angle": 170, "panel": "#2b1426", "ink": "#ffe9f1", "ice": "#ff8fb1", "amber": "#ffc27a"},
    {"id": "paper", "name": "Paper", "bg": "#f6efe3", "bg2": "#e8dcc6", "grad": True, "angle": 160, "panel": "#fffaf0", "ink": "#2b2118", "ice": "#2f7f79", "amber": "#b4531b"},
]
CHEAP = {"anthropic": "claude-haiku-5-5", "openai": "gpt-4o-mini"}


def rj(p, default):
    try:
        return json.loads(Path(p).read_text(encoding="utf-8"))
    except Exception:
        return default


def wj(p, data):
    Path(p).write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")


def safe(s):
    return re.sub(r"[^\w\- ]", "", s or "").strip()[:60] or "untitled"


def settings():
    return {**DEFAULTS, **rj(CONF / "settings.json", {})}


def custom_providers():
    out, cur = [], {}
    names = {"API KEY": "key", "NAME": "name", "URL": "url", "MODEL": "model"}
    for line in CUSTOM.read_text(encoding="utf-8").splitlines():
        m = re.match(r"\s*(API KEY|NAME|URL|MODEL)\s*:\s*(.*)", line, re.I)
        if not m:
            continue
        k = names[m.group(1).upper()]
        if k == "key" and cur.get("key"):
            out.append(cur); cur = {}
        cur[k] = m.group(2).strip()
    out.append(cur)
    res = []
    for c in out:
        if c.get("key") and c.get("name"):
            res.append({"id": "custom:" + c["name"], "name": c["name"], "type": "openai", "key": c["key"],
                        "url": c.get("url") or "https://api.openai.com/v1",
                        "models": [c.get("model") or "gpt-4o-mini"]})
    return res


def providers():
    k = rj(CONF / "keys.json", {})
    base = [{"id": "anthropic", "name": "Claude", "type": "anthropic", "key": k.get("anthropic", ""),
             "models": MODELS["anthropic"]},
            {"id": "openai", "name": "ChatGPT", "type": "openai", "key": k.get("openai", ""),
             "url": "https://api.openai.com/v1", "models": MODELS["openai"]}]
    return base + custom_providers()


def get_provider(pid):
    for p in providers():
        if p["id"] == pid:
            if not p["key"]:
                raise HTTPException(400, f"No API key for {p['name']}. Add it in Settings.")
            return p
    raise HTTPException(400, "Unknown provider")


async def stream_llm(p, model, system, messages, max_tokens):
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(180, connect=15)) as c:
            if p["type"] == "anthropic":
                url = "https://api.anthropic.com/v1/messages"
                hdr = {"x-api-key": p["key"], "anthropic-version": "2023-06-01"}
                body = {"model": model, "max_tokens": max_tokens, "system": system,
                        "messages": messages, "stream": True}
            else:
                url = p["url"].rstrip("/") + "/chat/completions"
                hdr = {"Authorization": "Bearer " + p["key"]}
                body = {"model": model, "stream": True,
                        "messages": [{"role": "system", "content": system}] + messages}
                body["max_completion_tokens" if p["id"] == "openai" else "max_tokens"] = max_tokens
            async with c.stream("POST", url, headers=hdr, json=body) as r:
                if r.status_code >= 400:
                    yield "error", (await r.aread()).decode(errors="ignore")[:400]
                    return
                async for line in r.aiter_lines():
                    if not line.startswith("data:"):
                        continue
                    d = line[5:].strip()
                    if d == "[DONE]":
                        break
                    try:
                        j = json.loads(d)
                    except Exception:
                        continue
                    if p["type"] == "anthropic":
                        if j.get("type") == "content_block_delta" and j["delta"].get("text"):
                            yield "text", j["delta"]["text"]
                        elif j.get("type") == "message_delta" and j["delta"].get("stop_reason") == "max_tokens":
                            yield "end", "cutoff"
                    else:
                        ch = (j.get("choices") or [{}])[0]
                        t = (ch.get("delta") or {}).get("content")
                        if t:
                            yield "text", t
                        if ch.get("finish_reason") == "length":
                            yield "end", "cutoff"
    except Exception as e:
        yield "error", f"{type(e).__name__}: {e}"


async def complete(p, model, system, user, max_tokens=1500):
    out = ""
    async for kind, v in stream_llm(p, model, system, [{"role": "user", "content": user}], max_tokens):
        if kind == "text":
            out += v
        elif kind == "error":
            raise HTTPException(502, v)
    return out


def sse(o):
    return f"data: {json.dumps(o, ensure_ascii=False)}\n\n"


CODE_RULES = (
    "You are in CODE MODE. Write the complete code first, each file in its own fenced block with the file name on "
    "the line before it. Do not chat before the code. After the code, add a short explanation (max 6 lines). "
    "Keep variable, function and class names consistent across all files. If you work step by step, finish one "
    "file fully before starting the next.")
HANDOFF_PROMPT = (
    "You ran out of tokens while writing code. Write a HANDOFF FILE so a different AI can finish the job without "
    "seeing this chat. Use these sections: GOAL; FILES DONE; FILE IN PROGRESS (exactly where it stopped, quote the "
    "last lines); REMAINING STEPS (numbered, step by step); SHARED NAMES (every variable, function, class, route, "
    "file name and data shape that must match exactly); CONVENTIONS (language, libraries, style). Be concrete.")


def build_system(req):
    parts = ["You are a helpful AI inside the app G.U.L.P."]
    if req.get("mode") == "code":
        parts.append(CODE_RULES)
    else:
        fl = rj(FILT / "filters.json", BASE_FILTERS)
        act = [f for f in fl if f["id"] in req.get("filters", [])]
        if act:
            parts.append("Follow these writing rules in your reply:\n" + "\n".join(f"- {f['name']}: {f['text']}" for f in act))
    if req.get("context"):
        parts.append("Memory from earlier conversations (use it as background, do not repeat it):\n" + req["context"][:30000])
    if req.get("handoff"):
        parts.append("You are CONTINUING unfinished work. Follow this handoff file exactly, keep every shared name "
                     "identical, and finish the remaining steps:\n" + req["handoff"][:30000])
    return "\n\n".join(parts)


app = FastAPI()


@app.get("/")
def index():
    return FileResponse(ROOT / "static" / "index.html")


app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")


def chat_path(cid):
    return CHATS / (re.sub(r"[^\w\-]", "", cid) + ".json")


def ctx_status(c):
    if len(c.get("messages", [])) < 2:
        return "none"
    f = c.get("ctx_file")
    p = CTX / f if f else None
    return "ok" if p and p.exists() and p.stat().st_size >= 200 else "missing"


def chat_list():
    rows = []
    for f in CHATS.glob("*.json"):
        c = rj(f, None)
        if c:
            rows.append({"id": c["id"], "title": c.get("title", "Chat"), "project": c.get("project", ""),
                         "updated": c.get("updated", 0), "ctx": ctx_status(c)})
    return sorted(rows, key=lambda r: -r["updated"])


def project_list():
    return sorted(d.name for d in CTX.iterdir() if d.is_dir() and d.name != "derivative")


def bg_file():
    return next(CONF.glob("background.*"), None)


def bg_version():
    f = bg_file()
    return int(f.stat().st_mtime) if f else 0


@app.post("/api/background")
async def set_background(request: Request, ext: str = "png"):
    ext = re.sub(r"\W", "", ext).lower()
    if ext not in ("png", "jpg", "jpeg", "webp", "gif"):
        raise HTTPException(400, "Use a png, jpg, webp or gif image")
    data = await request.body()
    if len(data) > 15_000_000:
        raise HTTPException(400, "Image is over 15 MB")
    for f in CONF.glob("background.*"):
        f.unlink()
    (CONF / f"background.{ext}").write_bytes(data)
    return {"ok": True, "v": bg_version()}


@app.get("/api/background")
def get_background():
    f = bg_file()
    if not f:
        raise HTTPException(404, "No background image")
    return FileResponse(f, headers={"Cache-Control": "no-cache"})


@app.delete("/api/background")
def del_background():
    for f in CONF.glob("background.*"):
        f.unlink()
    return {"ok": True}


@app.post("/api/custom")
def add_custom(r: dict):
    one = lambda k: re.sub(r"[\r\n]", " ", str(r.get(k, ""))).strip()
    if not one("key") or not one("name"):
        raise HTTPException(400, "A name and an API key are required")
    block = f"\n\nAPI KEY : {one('key')}\nNAME : {one('name')}\n"
    if one("url"):
        block += f"URL : {one('url')}\n"
    if one("model"):
        block += f"MODEL : {one('model')}\n"
    with CUSTOM.open("a", encoding="utf-8") as f:
        f.write(block)
    return {"ok": True}


@app.get("/api/state")
def state():
    k = providers()
    return {"settings": settings(), "chats": chat_list(), "projects": project_list(),
            "filters": rj(FILT / "filters.json", BASE_FILTERS), "themes": rj(THEMES, PRESET_THEMES),
            "providers": [{"id": p["id"], "name": p["name"], "models": p["models"], "has_key": bool(p["key"])} for p in k],
            "custom_file": str(CUSTOM), "root": str(ROOT), "bg_v": bg_version()}


@app.get("/api/chats")
def chats():
    return chat_list()


@app.get("/api/chats/{cid}")
def get_chat(cid: str):
    c = rj(chat_path(cid), None)
    if not c:
        raise HTTPException(404, "Chat not found")
    return c


@app.put("/api/chats/{cid}")
def put_chat(cid: str, c: dict):
    old = rj(chat_path(cid), {})
    c["ctx_upto"] = old.get("ctx_upto", 0)
    if old.get("ctx_file"):
        c["ctx_file"] = old["ctx_file"]
    c["updated"] = time.time()
    if c.get("project"):
        (CTX / safe(c["project"])).mkdir(exist_ok=True)
    wj(chat_path(cid), c)
    return {"ok": True}


@app.delete("/api/chats/{cid}")
def del_chat(cid: str):
    chat_path(cid).unlink(missing_ok=True)
    return {"ok": True}


@app.post("/api/projects")
def new_project(req: dict):
    (CTX / safe(req["name"])).mkdir(exist_ok=True)
    return {"ok": True}


@app.post("/api/chat")
async def chat(req: dict):
    p = get_provider(req["provider"])
    model, mode = req["model"], req.get("mode", "writing")
    mt = int(req.get("max_tokens") or 4096)
    system, msgs = build_system(req), req["messages"]

    async def gen():
        full, cut = "", False
        async for kind, v in stream_llm(p, model, system, msgs, mt):
            if kind == "text":
                full += v
                yield sse({"t": "text", "v": v})
            elif kind == "end":
                cut = True
            else:
                yield sse({"t": "error", "v": v})
                return
        if cut and mode == "code":
            goal = next((m["content"] for m in reversed(msgs) if m["role"] == "user"), "")
            try:
                note = await complete(p, model, HANDOFF_PROMPT,
                                     f"USER REQUEST:\n{goal[:6000]}\n\nOUTPUT SO FAR:\n{full[-14000:]}", 2000)
                text = f"{note}\n\n===== PARTIAL CODE WRITTEN SO FAR =====\n{full}"
                path = HAND / f"{time.strftime('%Y%m%d-%H%M%S')}_{safe(req.get('title', 'chat'))}.txt"
                path.write_text(text, encoding="utf-8")
                yield sse({"t": "handoff", "path": "handoffs/" + path.name, "text": text})
            except Exception as e:
                yield sse({"t": "error", "v": f"Output was cut off and the handoff failed: {e}"})
        yield sse({"t": "done"})

    return StreamingResponse(gen(), media_type="text/event-stream")


CTX_PROMPT = (
    "Turn this conversation into a CONTEXT file another AI can read to continue seamlessly. Plain text, these "
    "sections: SUMMARY; KEY FACTS; DECISIONS; STYLE AND TONE; OPEN THREADS. Be dense and specific. No filler.")


@app.post("/api/context/save")
async def save_context(req: dict):
    c = rj(chat_path(req["chat_id"]), None)
    if not c:
        raise HTTPException(404, "Chat not saved yet")
    msgs, start = c["messages"], c.get("ctx_upto", 0)
    new = [m for m in msgs[start:] if m.get("content")]
    if not new:
        return {"ok": True, "skipped": True}
    s = settings()
    pid = s["bg_provider"] or next((p["id"] for p in providers() if p["key"]), "")
    p = get_provider(pid or c.get("provider", "anthropic"))
    model = s["bg_model"] or CHEAP.get(p["id"]) or p["models"][0]
    text = "\n\n".join(f"{m['role'].upper()}: {m['content']}" for m in new)[-24000:]
    out = await complete(p, model, CTX_PROMPT, text, 1500)
    folder = safe(c["project"]) if c.get("project") else "derivative"
    (CTX / folder).mkdir(exist_ok=True)
    rel = c.get("ctx_file") or f"{folder}/{safe(c['title'])}_{c['id'][:6]}.txt"
    path = CTX / rel
    stamp = time.strftime("%Y-%m-%d %H:%M")
    if not path.exists() or path.stat().st_size == 0:
        head = f"CONTEXT FILE\nChat: {c['title']}\nProject: {c.get('project') or '-'}\n"
        path.write_text(head, encoding="utf-8")
    with path.open("a", encoding="utf-8") as f:
        f.write(f"\n===== Update {stamp} =====\n{out.strip()}\n")
    c["ctx_file"], c["ctx_upto"] = rel, len(msgs)
    wj(chat_path(c["id"]), c)
    return {"ok": True, "file": rel}


@app.get("/api/contexts")
def contexts():
    rows = []
    for f in sorted(CTX.rglob("*.txt"), key=lambda x: -x.stat().st_mtime):
        rel = f.relative_to(CTX).as_posix()
        rows.append({"path": rel, "name": f.stem, "folder": "Chats" if f.parent.name == "derivative" else f.parent.name,
                     "size": f.stat().st_size})
    return rows


def ctx_file(path):
    p = (CTX / path).resolve()
    if not p.is_relative_to(CTX.resolve()):
        raise HTTPException(400, "Bad path")
    return p


@app.get("/api/context/read")
def read_context(path: str):
    return {"text": ctx_file(path).read_text(encoding="utf-8")}


@app.delete("/api/context")
def delete_context(path: str):
    ctx_file(path).unlink(missing_ok=True)
    return {"ok": True}


@app.post("/api/filters")
def upsert_filter(f: dict):
    fl = rj(FILT / "filters.json", BASE_FILTERS)
    f["id"] = f.get("id") or "f" + str(int(time.time() * 1000))
    fl = [x for x in fl if x["id"] != f["id"]] + [f]
    wj(FILT / "filters.json", fl)
    return fl


@app.delete("/api/filters/{fid}")
def del_filter(fid: str):
    fl = [x for x in rj(FILT / "filters.json", BASE_FILTERS) if x["id"] != fid]
    wj(FILT / "filters.json", fl)
    return fl


@app.post("/api/themes")
def upsert_theme(t: dict):
    tl = rj(THEMES, PRESET_THEMES)
    t["id"] = re.sub(r"[^\w\-]", "", t.get("id") or "t" + str(int(time.time() * 1000)))
    i = next((n for n, x in enumerate(tl) if x["id"] == t["id"]), None)
    if i is None:
        tl.append(t)
    else:
        tl[i] = t
    wj(THEMES, tl)
    return tl


@app.delete("/api/themes/{tid}")
def del_theme(tid: str):
    tl = rj(THEMES, PRESET_THEMES)
    if len(tl) > 1:
        tl = [x for x in tl if x["id"] != tid]
        wj(THEMES, tl)
    return tl


@app.post("/api/settings")
def set_settings(s: dict):
    wj(CONF / "settings.json", {**settings(), **s})
    return settings()


@app.post("/api/keys")
def set_keys(k: dict):
    cur = rj(CONF / "keys.json", {})
    cur.update({a: b.strip() for a, b in k.items() if a in ("anthropic", "openai") and b.strip()})
    wj(CONF / "keys.json", cur)
    return {"ok": True}


if __name__ == "__main__":
    import uvicorn
    lan = settings()["lan"]
    if lan:
        try:
            ip = socket.gethostbyname(socket.gethostname())
            print(f"Other devices on your Wi-Fi: http://{ip}:8765")
        except Exception:
            pass
    print("G.U.L.P is running at http://127.0.0.1:8765  (close this window to stop)")
    threading.Timer(1.2, lambda: webbrowser.open("http://127.0.0.1:8765")).start()
    uvicorn.run(app, host="0.0.0.0" if lan else "127.0.0.1", port=8765, log_level="warning")
