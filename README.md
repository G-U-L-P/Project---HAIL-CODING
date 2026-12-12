# G.U.L.P - Project Hail Coding

A local AI chat app for Windows that lets you use several AIs in one place, keeps your memory between chats, and never loses your place when a model runs out of tokens.

**Developed and founded by:** ______________________

---

## How it started

G.U.L.P began with one frustration: being stuck with a single AI.

When that AI ran out of tokens, work stopped until the limit reset. Moving to another AI meant starting from zero, because there was no easy way to carry the conversation across. Copying and pasting context by hand was slow, and half of it got lost.

So the idea became an app that does three things:

1. Lets you use **many AIs** (Claude, ChatGPT, or any you add) from one window.
2. Turns every conversation into a **context file** that any AI can read later.
3. When code writing is cut off, writes a **handoff file** so a different AI can finish the job cleanly.

---

## How it works

G.U.L.P runs on your own PC. A small Python server handles all AI calls and file storage, and the interface opens in your browser at `http://127.0.0.1:8765`. Your API keys stay on your machine and are never placed in the web page.

### Context system
- A **background AI** reads your conversation and writes a structured text file with: Summary, Key Facts, Decisions, Style and Tone, and Open Threads.
- Each chat has **one** context file. Later saves are appended to it as dated updates.
- Save manually with **Save context**, or turn on **idle auto-save** (default 10 seconds after the chat goes quiet).
- Chats outside a project save to `context/derivative/`. Chats inside a project save to `context/<ProjectName>/`.
- A **red dot** next to a chat in the sidebar means its context file is missing or nearly empty.
- In any new chat, press **Import context** to pick a saved context from a list, or choose **Open from files** to load any `.txt` file.

### Writing mode
- Reusable **filters**, each with a name and instruction text (for example "First person" or "Past tense").
- Stack several filters at once. Create, edit and delete your own.
- Filters ship with three starters and are saved in `filters/filters.json`.

### Code mode
- The AI writes the code first and explains briefly after.
- If a reply is **cut off by the token limit**, G.U.L.P automatically writes a **handoff file** into `handoffs/`. It contains the goal, finished files, exactly where the code stopped, numbered remaining steps, the variable and function names that must match, and the partial code.
- You then pick **which AI continues**, and it picks up from the handoff.

### Projects
A project is its own folder inside `context/`. Every chat in the project stores its context there.

---

## Specifications

| | |
|---|---|
| Platform | Windows PC |
| Requires | Python 3.10 or newer (tick "Add python.exe to PATH") |
| Backend | Python, FastAPI, Uvicorn, httpx |
| Frontend | Plain HTML, CSS and JavaScript (no frameworks) |
| Address | `http://127.0.0.1:8765` |
| Storage | Plain files in the app folder (JSON and TXT) |
| Providers | Claude, ChatGPT, plus any number of custom AIs |

### Folder layout
```
G.U.L.P/
├── server.py
├── start.bat
├── requirements.txt
├── Custom API keys.txt     your extra AIs and extra Claude keys
├── static/                 the interface
├── chats/                  saved chats
├── context/
│   ├── derivative/         contexts for chats outside projects
│   └── <ProjectName>/      contexts for that project
├── handoffs/               "finish this code" files
├── filters/                saved writing filters
└── config/                 settings, keys, themes, background image
```

---

## Instructions

### 1. Install
1. Install **Python 3.10 or newer** from python.org. During setup, tick **"Add python.exe to PATH"**.
2. Download this repository (green **Code** button > **Download ZIP**) and extract it to a folder, for example `C:\GULP`.
3. Double-click **`start.bat`**. The first run installs what it needs, which takes a minute. Later runs start in seconds.
4. Your browser opens at `http://127.0.0.1:8765`. Keep the black window open while you use the app. Close it to stop G.U.L.P.

### 2. Add your API key
1. Open **Settings** (bottom of the sidebar).
2. Paste your Claude or ChatGPT key into its box and press **Save**.
3. For extra AIs or extra Claude keys, use **Add another AI** in Settings, or edit `Custom API keys.txt`.

Keys come from the provider's developer site, not from the normal chat website, and API usage is billed separately.

### 3. Start chatting
1. Press **+ New chat**.
2. Choose the AI and model at the top, and the mode: **Writing** or **Code**.
3. Type your message and press **Enter**. Use **Shift + Enter** for a new line.

### 4. Save and reuse context
- Press **Save context** any time. The background AI writes a context file for this chat. Saving again adds to the same file.
- To save automatically, turn on **Auto-save context** in Settings.
- In a new chat, press **Import context**, then pick a saved context or choose **Open from files**. The chat shows a "Context" tag, and the AI now knows what happened before.
- A red dot next to a chat means its context file is missing or almost empty. Press **Save context** to fix it.
- Set a strong **Background AI** in Settings before relying on contexts.

### 5. Writing mode
1. Press **Filters** in the top bar.
2. Tick the filters you want. They stack.
3. Use **+ New filter** to add your own: give it a name and the instruction or context the AI should follow.

### 6. Code mode
1. Switch to **Code** and describe what you need. The code comes first, then a short explanation.
2. If the reply runs out of tokens, a **handoff card** appears and a handoff file is saved in `handoffs/`.
3. Pick which AI should continue, press **Continue**, and it picks up from the handoff.
4. To test handoffs, lower **Code mode: max tokens** in Settings.

### 7. Projects
1. Press **+** next to **Projects** and name it.
2. Open the project in the sidebar and press **+ Chat in <name>**.
3. Every chat in the project saves its context in `context/<ProjectName>/`.

### 8. Customize
Open **Settings** to change the theme, add your own colours, upload a background image, and adjust opacity and animations.

### 9. Update to a new version
Download the new files and copy them over your old folder. Your keys, chats, contexts, filters and themes are kept because they live in their own folders. Press **Ctrl + F5** in the browser afterwards to load the new interface.

### Troubleshooting
| Problem | Fix |
|---|---|
| "Python was not found" | Reinstall Python and tick **Add python.exe to PATH**. |
| Page won't load | Make sure the black `start.bat` window is still open. |
| Port already in use | G.U.L.P is already running. Close the other window and start again. |
| "No API key" message | Add the key in Settings and press **Save**. |
| Looks wrong after an update | Press **Ctrl + F5**. |
| Context save fails | Check the key and credit for your Background AI in Settings. |
| New AI missing from the list | Check `Custom API keys.txt`, then reopen Settings. |
| Other devices can't connect | Turn on **Allow other devices on my Wi-Fi**, restart G.U.L.P, and use the address shown in the black window. |

---

## Adding AIs and API keys

- **Claude and ChatGPT:** paste the key in Settings and press Save.
- **More AIs or more Claude keys:** use **Add another AI** in Settings, or edit `Custom API keys.txt`. One block per AI, separated by a blank line:

```
API KEY : your-first-key
NAME : Claude work
TYPE : claude

API KEY : your-key-for-another-ai
NAME : My Other AI
URL : https://example.com/v1
MODEL : model-name
```

`TYPE : claude` is for extra Claude keys. Without it, the entry is treated as an OpenAI-style AI. `URL` and `MODEL` are optional.

---

## Customization

- **Themes:** six built in (Abyss, Daylight, Ember, Aurora, Rose dusk, Paper). Make your own with a solid or gradient background, panel colour, text colour, and a cool and a warm accent.
- **Your own background image:** upload any png, jpg, webp or gif. Use **Match my background image** to build a theme from its colours.
- **Backgrounds:** Living (drifting colour and rising bubbles), Still, My image, or Off.
- **Sliders:** background opacity and panel opacity.
- **Logo:** changes colour with your theme.
- **Animations:** can be switched off completely.
- **Settings:** background AI choice, idle auto-save time, code-mode token limit, and an optional Wi-Fi toggle.

---

## Recommended setup

### Use paid API keys
G.U.L.P works best with **paid** API keys from providers such as Claude (Anthropic) and OpenAI. Paid keys give steadier access, higher limits, and better models, which matters for long chats, code mode and context writing.

You can try free or low-limit keys, and some may work. The developer does not use them, and does not recommend them for regular use. Expect rate limits, shorter replies, more failures, and weaker context files.

### Use a strong AI as the background AI
The background AI is the link between your conversations and every future chat. It reads your chat and writes the context that another AI will rely on. If it is weak, the context is vague or wrong, and the next AI starts from bad information.

- Set a **strong model** as the Background AI in Settings (a top-tier Claude or OpenAI model).
- By default, if you leave the model box empty, G.U.L.P picks the **cheapest** model of the provider. That is fine for testing, but for real work type the name of a stronger model.
- Skim your context files now and then. They are plain text, and you can fix or delete them.

---

## Privacy and security

- Keys are stored on your PC in plain text (`config/keys.json` and `Custom API keys.txt`). Anyone with access to your files can read them.
- Your chat text is sent to the AI providers you choose, and is subject to their terms.
- By default the app only listens on your own computer. If you turn on **Allow other devices on my Wi-Fi**, anyone on that network who can reach your PC can open the app and use your keys. There is no login. Only enable it on a network you trust.
- Never upload `config/`, `chats/`, `context/` or `Custom API keys.txt` to GitHub. Use the included `.gitignore`.

---

## Disclaimer

G.U.L.P is provided **"as is"**, without warranty of any kind. It is a tool that connects you to third-party AI services.

The creator and contributors of this application:
- do not control how anyone uses it, and **take no part in, and accept no responsibility for, any misuse**;
- are **not liable** for any damage, loss, cost or consequence that comes from using it, including API charges, lost data, leaked keys, or content created with it;
- do not endorse using it to break the law, harm others, or violate the terms of any AI provider.

You are fully responsible for your own use, your API keys and spending, the content you create, and following the rules of the AI providers you connect to.

---

## Roadmap ideas (v1.2)

- Automatic switching between API keys when one hits a limit
- Auto-continue for handoffs
- A shared context for a whole project
- Search across chats and contexts
- Export chats and code as Markdown or ZIP
- Token and cost counter
- `G.U.L.P.exe` build and a phone-friendly layout

---
Copyright © 2026 G.U.L.P Softwares. All rights reserved.

G.U.L.P - Project Hail Coding
Developed and founded by Dhruv.
