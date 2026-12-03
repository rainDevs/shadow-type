# System model: Shadow Type

Generated from the project's code on 2026-12-03. Review and correct it before drawing diagrams.

## 1. System

Shadow Type: a browser arcade typing-fighter ("Type. Strike. Survive."). Typing speed and accuracy in a timed window become damage. Two modes: Training (vs a CPU fighter, fully client-side) and Arena PVP (two humans over a WebSocket server). `README.md`, `src/App.jsx:28`.

The app has **no sign-in, no accounts and no roles**. There is **no database**: the only persistence is browser LocalStorage for settings (`src/utils/storage.js:3`). The Arena server keeps rooms in memory only (`server/arena-server.js:65-72`).

## 2. Roles and outside systems

| Name | Kind | What it may do (summary) | Source |
|---|---|---|---|
| Player | role (anonymous, the only role) | Play Training; play Arena (queue, create room, join by code); change settings; read How to Play / About | `src/components/MainMenu.jsx:15-27` |
| Arena opponent | role (another Player) | Same as Player, paired in a room; receives strikes, forfeit and disconnect events | `server/arena-server.js:234-257` |
| Arena WebSocket server (Render) | outside system (own code, separate host) | Pairs players, runs windows, computes damage and HP | `server/arena-server.js:1-6`, `render.yaml` |
| Vercel Analytics | outside system | Receives page analytics from the client | `src/App.jsx:2,240` |
| Google Fonts | outside system | Serves the "Press Start 2P" font | `index.html:14-17` |

## 3. Permissions

No roles or permission checks exist in the code. Every Player can use every module. The only gate is the Arena platform pool (see ARN).

| Module (code) | Player |
|---|---|
| TRN Training | yes |
| ARN Arena PVP | yes (mobile pairs only with mobile, desktop only with desktop) |
| SET Settings | yes |
| INF How to Play / About | yes |

Source: no guards in `src/App.jsx:162-241`; pool rule `server/arena-server.js:339-341`.

## 4. Modules

### TRN - Training (vs CPU) (roles: Player)

- **Choose mode**: input BLITZ 15s / RAPID 30s / MARATHON 60s; checks id is known, else `medium`; writes LocalStorage `settings.mode`; output difficulty screen. Source: `src/data/modes.js:91-110`, `src/App.jsx:92-99`.
- **Choose difficulty**: input EASY / MEDIUM / HARD; checks id known, legacy `normal` becomes `medium`; writes `settings.difficulty`. CPU damage EASY 6-12, MEDIUM 13-18, HARD 19-24; telegraph 2500 / 2300 / 2000 ms; both fighters 100 HP. Source: `src/data/difficulty.js:56-84`, `src/App.jsx:33-37,101-111`.
- **Choose hero**: input hero-1/2/3; checks id known, else `hero-1`; writes `settings.hero`; CPU hero is random from the other two. Source: `src/App.jsx:113-125`, `src/data/heroes.js`.
- **Fight**: input typed characters in a timed window. Player window ends, then damage = round(adjusted WPM / 3.5) clamped 2-24 (adjusted WPM = gross x accuracy). Score = 10 per correct char + window bonus (accuracy x words x 10 + damage x 10). Then CPU strikes for random damage in the difficulty range. Ends at 0 HP: Victory or Defeat. Errors shown: none (wrong keys flash MISS, never block). Reads LocalStorage `settings`; writes nothing. Output HP bars, strike animation, results (score, avg WPM, accuracy, total damage, turns, words). Source: `src/utils/damageCalculator.js:8-32`, `src/utils/typingMetrics.js:39-51`, `src/utils/scoreCalculator.js`, `src/hooks/useTypingGame.js:300-302,327-361`.
- **Pause / resume**: `ESC` toggles pause; PauseMenu offers resume, restart, menu. Source: `src/components/BattleScreen.jsx:79-84,200`.
- **Rematch / menu**: from Victory/Defeat. Source: `src/components/BattleScreen.jsx:195-197`.

### ARN - Arena PVP (roles: Player)

- **Enter lobby**: input mode (short/medium/long), name (max 12 chars, default `SHADOW`), action Find Match / Create Room / Join Room. Join code: 4 chars, A-Z0-9, uppercased; Join button disabled while empty. Source: `src/components/ArenaLobby.jsx:15,63,75-91,119-136`, `src/App.jsx:127-139`.
- **Connect**: client opens WebSocket to `VITE_ARENA_URL`, else `wss://shadow-type.onrender.com` (non-localhost), else `ws(s)://<host>:8787`. 4000 ms connect timeout, retry every 4000 ms; UI stays on "Waiting for Opponent..." until live. Platform sent = mobile or desktop. Source: `src/net/netClient.js:6-26,20-62`, `src/net/useNetGame.js:308-319,516-536`, `src/components/ArenaBattleScreen.jsx:216`.
- **Find Match (`queue`)**: server normalises name (12 chars), mode (unknown becomes `medium`), platform; removes the client from other queues; closes any old room (`peer-left` to rival); pairs with first waiting client in the same `mode:platform` queue, else `queued`. Source: `server/arena-server.js:288-315`.
- **Create Room (`create`)**: creates a room with a 4-letter code from `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (no collisions) and a random seed; replies `room-created`. Source: `server/arena-server.js:41-46,202-225,320-328`.
- **Join Room (`join`)**: checks in order: room exists (`room-not-found`), has fewer than 2 players (`room-full`), not over (`room-closed`), same platform (`platform-mismatch`, UI text: "That room is in a different pool — mobile plays mobile, desktop plays desktop."); then starts the match. Other error shown as raw code, fallback "Could not join.". Source: `server/arena-server.js:329-346`, `src/components/ArenaBattleScreen.jsx:292-299`.
- **Match start**: server sends `matched` (seed, you, opponent name/hero, HP) to both; client shows "Match Found!", 3, 2, 1, "Type!" on a fixed local schedule; server opens window 3200 ms after match. Source: `server/arena-server.js:15,234-257`, `src/net/useNetGame.js:328-348`.
- **Typing window**: both type the same seeded passage for 15/30/60 s; client sends `turn` (correct, total, wpm, words, scoreGain). Server accepts only current `windowId`, first report per player wins. Source: `server/arena-server.js:365-388`, `src/net/useNetGame.js:148-170`.
- **Resolve window**: when both reported, or 2500 ms after window end: damage = round(min(250, wpm)/3.5) clamped 2-24 (0 if nothing typed or no report); the higher damage strikes first (ties: player 0); a lethal first strike cancels the second; HP sent as `hp`; score sums client `scoreGain` capped 5000. At 0 HP sends `end` with winner (-1 draw). Next window 900 ms later. Source: `server/arena-server.js:13-15,23,36-39,124-200`.
- **Forfeit**: `ESC` opens "Leave the arena?" confirm ("Quitting now forfeits the match — your rival takes the win."); Forfeit sends `forfeit`; server marks room over and sends `end` to both with `byForfeit`. If still waiting, just leaves. Source: `server/arena-server.js:347-364`, `src/components/ArenaBattleScreen.jsx:147-152,258-285`.
- **Disconnect**: mid-match close sends `peer-left` to the rival; UI "Rival disconnected - Your opponent left the arena." Own drop while playing shows error `connection-lost`. Source: `server/arena-server.js:391-405`, `src/components/ArenaBattleScreen.jsx:248-258`, `src/net/useNetGame.js:510-513`.
- **Rematch**: re-queues on a fresh socket (`action: queue`, code cleared). Source: `src/App.jsx:153-160`.
- **Health / ping**: `GET /healthz` returns `ok`; any other HTTP returns 426 "arena websocket only"; WS `ping` returns `pong`; bad JSON returns error `bad-json`. Source: `server/arena-server.js:52-60,277,287`.
- Reads/writes: in-memory `clients`, `rooms`, `byCode`, `queues` only; rooms deleted 30 s after match end. Source: `server/arena-server.js:65-72,191-193,290`.

### SET - Settings (roles: Player)

- **Change settings**: music volume, SFX volume, mute, reduced motion; writes LocalStorage `shadowType.settings` (private mode safe: failures ignored). Source: `src/components/Settings.jsx:20-55`, `src/utils/storage.js:3-30`.

### INF - How to Play and About (roles: Player)

- Static screens. Source: `src/App.jsx:196,200`.

### PWA - Offline shell (roles: Player)

- Production builds register `sw.js`: caches app shell and assets (navigations network-first, assets stale-while-revalidate); Training works offline, Arena needs network. Cache `shadow-type-v1`. Source: `src/main.jsx:8-12`, `public/sw.js:1-60`.

## 5. Sign-in rules

none. No sign-in, sessions, lockout or passwords. Player name is free text, 12 characters, not unique. Source: `server/arena-server.js:281`.

## 6. Data stores

| ID | Table(s) | Notes | Source |
|---|---|---|---|
| D1 | LocalStorage key `shadowType.settings` (browser) | musicVolume, sfxVolume, muted, reducedMotion, hero, mode, difficulty | `src/utils/storage.js:3,25-33` |
| D2 | Arena in-memory state (server process): `clients`, `rooms` (with hp, score, turns, timers), `byCode`, `queues` | Lost on restart or Render sleep; no persistence | `server/arena-server.js:65-72` |

Left out of diagrams: service-worker cache `shadow-type-v1` (`public/sw.js:6`). No database, migrations or sessions exist. README mentions high scores in LocalStorage, but the code stores only settings (`STORAGE_KEYS` has one key).

## 7. Deployment

- Stack and versions: React 19, Vite 8, PixiJS 8 frontend; Node (ES modules) + `ws` 8 server. `package.json`.
- Hosting: frontend on Vercel (`vercel.json`, build `npm run build`, output `dist`); Arena server on Render free web service (`render.yaml`, start `node server/arena-server.js`, health check `/healthz`). `DEPLOY.md`.
- Ports and protocols: HTTPS 443 to Vercel; WSS to `shadow-type.onrender.com` (Render injects `PORT`); local dev WS `:8787` (`PORT` / `ARENA_PORT`), Vite `:5173`. `server/arena-server.js:12`, `DEPLOY.md`.
- TLS: provided by Vercel and Render; no cert in repo. Page over HTTPS requires `wss://`.
- Domain: `shadowtype.fun` (Hostinger DNS to Vercel). `DEPLOY.md`.
- Storage paths: none on server; browser LocalStorage and Cache Storage.
- Internet needed? Yes for first load and fonts (Google Fonts CDN, `index.html:14-17`) and Analytics; Training works offline after first load via service worker. Arena always needs network.
- Hardware a feature needs: keyboard or phone soft keyboard (`src/hooks/useVisualViewportKeyboard.js`); audio output; no camera or printer.
- Clock the system trusts: server clock sets window `endsAt`; client uses its own clock for the countdown and window timer, so clock skew can shift the window end by up to the skew. `server/arena-server.js:110-114`, `src/net/useNetGame.js:132-143`.
- Free-tier sleep: Render sleeps after ~15 min idle, first connect takes 30-60 s. `DEPLOY.md`.

## 8. Physical setup

Answered by the user (not in the code):

- Server: Render free tier (`wss://shadow-type.onrender.com`); it sleeps when idle.
- Devices: players use laptops (desktop pool) and phones (mobile pool).
- Connection: home Wi-Fi, over the internet to Vercel and Render. No VPN or shared LAN, so laptop and phone never share a network with the server.

## 9. Open questions

- README says high scores persist in LocalStorage, but no score storage exists in the code. Is that feature removed or planned?
- Arena `turn` reports are trusted up to caps (wpm 250, total 2000): is anti-cheat out of scope?
