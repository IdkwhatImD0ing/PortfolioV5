# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

`art3m1s.me` — a voice-driven AI portfolio. The home page (`/`) is 日月神教, the Sun Moon Divine Sect: a scroll-driven fly-through of a mountain xianxia sect, drawn by our own WebGPU renderer (`src/stage/`, start with `../docs/scene/new-renderer-log.md`; browsers without WebGPU get the older three.js scene, `?scene=old`), where each of eleven stops holds one section of the portfolio (code in `src/app/sect/`, pure logic in `src/lib/sect/`). You can also talk to it: a Retell-powered voice agent, presented as a senior disciple of the sect (its labels never say "AI"), listens, semantic-searches projects in Pinecone, and **takes you to the right stop in real time** by emitting tool calls that the frontend turns into the map's ink fast travel and readers.

The sect replaced the one-page portfolio as the home page in October 2026 (its section components were archived, out of the repo). `/sect` permanently redirects to `/` (`src/app/sect/route.ts`), keeping the query string and hash. `?view=page` reads the whole portfolio as one page without 3D, and the server renders the portfolio as text under the flight for crawlers and no-JS visitors (`src/app/sect/summary.tsx`).

The only other page is `/music` (`src/app/music/`): a player for the soundtrack with each song's whole lyrics and no 3D. It uses the same backend music routes as the flight but its own small audio player (`song-player.ts`, an `<audio>` element), not the flight's Web Audio engine. See `docs/music/music-page.md`.

This directory (`client/`) is the frontend. It was the `client-new/` redesign until the original frontend was retired (June 2026, see `docs/history/legacy-client-retirement.md` at the repo root) and this package was renamed to `client/`.

## Monorepo layout (paths relative to repo root, one level up)

- `client/` — **this package.** Next.js 15 (App Router) · React 19 · TS 5 · Tailwind v4. Vitest tests. Package manager is **pnpm**.
- `server/` — FastAPI WebSocket backend. The voice agent (OpenAI Agents SDK), navigation + project-search tools, and prompt-injection guardrails live here. Managed with **uv**.
- `pinecone/` — one-shot ingestion: `data.json` → embeddings → Pinecone index.
- `browserless/` — headless browser sidecar (resume/preview rendering on Cloud Run).
- `blender/xianxia-sect/` — the sect's scene: Blender Python, the light bake and the packer for `public/sect/full`. `spec.md` there is the scene's contract.
- `docs/` — every doc: the design-decisions log (`docs/decisions/`), the sect UI, the scene, the voice backend, deploy and rollback. Index: `docs/README.md`. Add a dated entry to the decisions log in the same commit as a design decision.
- `Makefile` (root) — orchestrates all services together (server + client + ngrok).

## Commands

Run from `client/`:

```bash
pnpm dev          # next dev --turbopack (:3000)
pnpm build        # next build
pnpm lint         # eslint (next lint)
pnpm typecheck    # tsc --noEmit
pnpm test         # vitest run (one-shot, what CI runs)
pnpm test:watch   # vitest watch
```

Run a single frontend test file or by name:

```bash
pnpm exec vitest run src/lib/voice-bus.test.ts
pnpm exec vitest run -t "metaToNavigationAction"
```

CI for `client` runs `lint` → `typecheck` → `test` (see `.github/workflows/test.yml`). All three must pass.

Backend (run from repo root `server/`):

```bash
uv run uvicorn main:app --reload                 # :8000
uv run pytest tests/ -v --tb=short               # all backend tests
uv run pytest tests/test_main.py::test_name -v   # single test
```

Whole-system, from repo root (these target macOS/tmux/Apple Terminal — on Windows run the services manually):

```bash
make dev      # server + client side-by-side (tmux if available)
make test     # backend + frontend (lint + typecheck + vitest, matching CI)
make pull-secrets   # pulls server/.env from GCP Secret Manager (needs gcloud auth)
```

## Testing in a browser: keep the site muted

Bill is at this PC and must not hear the site while you (or any subagent) test it. This applies to every browser: the in-app pane, Playwright, and his Chrome.

- Before the first click on the page, set `localStorage["sect.music.muted"] = "1"` (the key is `MUTE_KEY` in `src/lib/sect/music.ts`) and reload. Sound is on by default, so without a saved `"1"` (a fresh profile, or a `"0"` from an earlier run) the music starts on the first click, tap or key.
- Never press "Turn on sound" or the speaker toggle to unmute. If a check truly needs playing audio (the word-by-word lyric fill only runs while a track is audible), mute the tab or browser itself instead (for Playwright, launch with `--mute-audio`), or ask Bill first.
- When you finish, leave the saved choice at muted.
- `/music` (the player page) does not read that mute: its play button always plays. There, set `localStorage["sect.music.volume"] = "0"` and reload before pressing play, a song or a lyric line. The song still runs, so the lyrics can be checked in silence. Do not press its speaker button or M: at zero they bring the sound back at half. Leave the saved volume at `"0"` only while testing; it is the flight's volume too, so put back what was there (or remove the key) when you finish on Bill's own browser profile.
- Put this rule in every subagent or workflow brief that opens the site.

## Architecture: the voice → navigation pipeline

The non-obvious core of this project is a contract that spans the browser, the backend, and a Pusher channel. Reading any one file in isolation won't show it.

1. **Browser starts a call.** `src/components/voice-orb/` is the voice and text-chat UI, mounted by the sect (`src/app/sect/experience/voice.tsx` `SectVoice`, dressed as a 传音符 talisman by `sect.css`). It makes up a random channel id and subscribes to the Pusher channel `voice-<id>` (`src/lib/voice-events.ts`), lazy-imports `retell-client-js-sdk` (3.x), POSTs to `src/app/api/create-web-call/route.ts` (a thin server-side proxy that injects `RETELLAI_API_KEY` and calls Retell's `/v3/create-web-call`) with the id in the call's `metadata.events_channel`, then opens the WebRTC call with the returned `call_id`, `access_token`, `transport` and `ice_servers`. The API routes (create-web-call and `/api/chat`) choose the sect's voice persona from the Referer path: `/` (the sect) and `/sect` get `persona: "ming-sect"` (`lib/sect/persona.ts`); the backend's default is the classic persona.

2. **Server agent runs the conversation.** Retell bridges audio to the FastAPI WebSocket in `server/main.py` (`/{OBFUSCATED_WS_PATH}/{call_id}`). `server/llm.py` runs an OpenAI Agents SDK agent and, beside it, an input guardrail (`guardrail_agent`) that screens each user turn for jailbreak/off-topic. The answer streams immediately; if the guardrail trips, the run is cancelled and text chat gets a `replace` chunk that swaps the reply for a refusal (voice stops mid-answer and apologizes). Project lookups go through `server/project_search.py` (Pinecone).

3. **Agent navigates by calling tools.** When the agent calls a display tool (`display_homepage`, `display_project`, etc.), `server/navigation.py:tool_call_to_metadata()` converts it into a navigation dict `{type: "navigation", page, project_id?}`. `server/main.py` sends it to Retell as a metadata event (which v3 calls no longer forward to the browser) and publishes it as a `navigation` event on the call's Pusher channel (`server/voice_events.py`, which reads the channel from the call details). Retell's live transcript updates are republished the same way, as `transcript` events holding the last few lines, each with its `index` in Retell's transcript.

4. **Browser turns events into motion.** The voice orb's channel handlers pass `navigation` payloads to `applyNavigation()` in `src/lib/voice-bus.ts`, and fold `transcript` lines into the captions by index (`mergeVoiceLines()` / `withVoiceLines()` in `src/lib/transcript.ts`). The Speaking/Listening line reads the agent's audio level (`src/lib/talk-detector.ts`), since v3 calls send no talking events either. In `applyNavigation()` `metaToNavigationAction()` maps the server's `page` value to a section (`PAGE_TO_SECTION`) and returns a `VoiceBus` command (`open` for a project, else `scroll`). `VoiceBus` is a tiny pub/sub; the sect subscribes through `useVoiceRouting()` (`src/app/sect/experience/voice.tsx`), resolves the command to a stop with `commandTarget()` (`src/lib/sect/content.ts`, via `areaForSection()` in `src/lib/sect/areas.ts`), and goes there by the map's fast travel: ink spreads from the talisman, the camera moves underneath, and the ink clears once the place has settled (`src/lib/sect/agent-travel.ts`, `routeVoice` / `travelTo` in `sect-experience.tsx`). A reader the agent asked for opens after that (in the page view, the page scrolls instead).

### The wire contract — keep these in sync

`server/navigation.py` and `client/src/lib/voice-bus.ts` are two halves of one contract:

- Every `page` value `navigation.py` can emit **must** exist as a key in `PAGE_TO_SECTION` in `voice-bus.ts`, and that section must be a stop's `sectionId` in `src/lib/sect/areas.ts` (the hash that opens it, e.g. `#projects`). `voice-bus.test.ts` checks every page resolves to a stop; `server/tests/test_personas.py` checks each tool flies where the sect prompt says.
- `navigation.py`'s `NAVIGATION_PAGES` frozenset exists for parity testing.

The Pusher channel is a second contract: `CHANNEL_PREFIX` (`voice-`), the event names (`navigation`, `transcript`), the transcript line shape (`{index, role, content}`) and the `metadata.events_channel` field must match between `server/voice_events.py` and `src/lib/voice-events.ts`. The server accepts only a lowercase UUID as the id.

Changing a navigable destination means editing all three: the tool/page mapping in `navigation.py`, the `PAGE_TO_SECTION` + `NavigationMeta` types in `voice-bus.ts`, and the stop's `sectionId` in `areas.ts` (plus the sect prompt's place list in `server/prompts_sect.py`). There are no DOM sections to scroll to any more.

## Frontend conventions

- **`src/app/page.tsx` is a server component** that renders the sect (`SectClient`), the portfolio as text under it (`SectSummary`) and a `<noscript>` rule. Title, description, share cards and JSON-LD live in `src/app/layout.tsx`; the share image is `public/og-image.jpg`. The portfolio is one page, not a router: "navigation" means flying to a stop (the URL hash names it), not changing routes. (`/music` is a separate page with its own title and description in `src/app/music/page.tsx`; nothing in the flight links to it.)
- **Pure logic is extracted from components and unit-tested** in `src/lib/` (`voice-bus.ts`, `transcript.ts`, `portfolio-data/`, `project-fallback.ts`, and everything under `src/lib/sect/`). When adding behavior, prefer putting the pure part in `src/lib` with a `.test.ts` rather than inlining it in a component.
- **Portfolio content lives in `src/lib/portfolio-data/`** (typed `Project`, `Hackathon`, `Education`, etc.). Projects can be addressed by `id` or `aliases` — use `findProject(idOrAlias)` so the agent's Pinecone/Devpost slug resolves to the local project. `src/data/pinecone-projects.json` is the agent-side project data.
- **Styling is Tailwind v4** with CSS custom properties (e.g. `var(--grad)`, `border-line-soft`, `text-magenta`) defined in `src/app/globals.css` (the voice orb's palette), and the sect's own ink, paper and gold in `src/app/sect/sect.css` and `content/content.css`. Match the existing arbitrary-value + custom-property idiom rather than introducing new color literals.

## Environment

`client` env vars (see `.env.local.example`):

```bash
RETELLAI_API_KEY=...              # server-only, used by the create-web-call proxy
NEXT_PUBLIC_RETELL_AGENT_ID=...   # the Retell agent the browser dials
NEXT_PUBLIC_API_URL=...           # optional; backend pinged on page load to wake Cloud Run, and where /api/chat proxies text chat
NEXT_PUBLIC_APP_URL=...           # locks the proxy's CORS origin in prod
RETELL_SECT_AGENT_ID=...          # optional, server-only; a sect call for the production agent dials this agent instead
NEXT_PUBLIC_PUSHER_KEY=...        # optional; Pusher app key for voice events (defaults to the app in voice-events.ts)
NEXT_PUBLIC_PUSHER_CLUSTER=...    # optional; defaults to us3
```

The backend (`server/.env`) needs `RETELL_API_KEY`, `OPENAI_API_KEY`, `PINECONE_API_KEY` (validated at startup in `main.py`), plus optional `OBFUSCATED_WS_PATH`, `LLM_DEBUG`, `FIRETRACE_API_KEY` (records every agent run at tracing.art3m1s.me; one key per environment, see `server/README.md`) and `PUSHER_SECRET` (without it, voice calls work but the page doesn't follow along and the call panel shows no captions).
