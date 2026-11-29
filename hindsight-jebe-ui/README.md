# hindsight-jebe-ui

A second web UI for Hindsight memory, next to the upstream control plane: all banks in one place,
a day timeline, a hard personal/work label, and a review of what consolidation changed overnight.

Four screens: **Обзор** (`/`), **Память** (`/memories`), **День** (`/day/YYYY-MM-DD`), **Ночь** (`/night`).
The `Все | Личное | Рабочее` switch, bank filter and search live in the URL (`?scope=&bank=&q=`) and apply everywhere.

It talks to Hindsight only through `@vectorize-io/hindsight-client@1.3.0`, from the server
(server components and server actions). The API URL and key never reach the browser.
There is no login: put it behind an authenticating proxy.

## Environment

| Variable | Default | Meaning |
|---|---|---|
| `HINDSIGHT_API_URL` | `http://localhost:8888` | Hindsight API base URL |
| `HINDSIGHT_API_KEY` | — | Optional bearer token |
| `DATA_DIR` | `./data` (`/data` in Docker) | Where manual labels are stored (`scopes.json`); mount a volume |
| `PORT` | `3100` | HTTP port |
| `TZ` | system (`Asia/Almaty` in Docker) | Day boundaries and hours on «День» |

## Personal / work label

Resolved per memory in this order: manual label from `DATA_DIR/scopes.json` (key `bank_id:memory_id`)
→ tag `scope:personal` / `scope:work` → bank default (`split-the-bill` = work) → unlabeled.
Hindsight 1.3.0 cannot add tags to an existing memory, so manual labels live here, not in Hindsight.

## Run

```bash
npm install          # needs npm 11 (Node 24); npm 10 crashes on sharp's optional peers
# `npm run build` fetches Geist / Geist Mono from Google Fonts once (next/font self-hosts them in the bundle)
HINDSIGHT_API_URL=http://localhost:8888 npm run dev   # http://localhost:3100
npm test             # unit tests (scope, night diff, day grouping)
```

Docker (build context is this directory):

```bash
docker build -t hindsight-jebe-ui .
docker run -p 3100:3100 -e HINDSIGHT_API_URL=http://hindsight:8888 -e TZ=Asia/Almaty -v jebe-ui-data:/data hindsight-jebe-ui
```

## Local backend with synthetic data

`dev/demo_backend.py` starts Hindsight 1.3.0 with no Docker and no LLM key. It uses the provider
stub from `hindsight-system-tests`, which answers the LLM and embedding calls deterministically.
It then fills two banks with a made-up day and runs a "night" pass (`POST /consolidate`) that
changes some observations and adds new ones.

```bash
uv venv .venv && uv pip install -p .venv/bin/python "hindsight-api-slim[embedded-db]==1.3.0" "hindsight-client==1.3.0" fastapi uvicorn httpx
PYTHONPATH=../hindsight-system-tests .venv/bin/python dev/demo_backend.py   # serves on :8888
```
