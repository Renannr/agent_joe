# Joe — frontend

React 19 + TypeScript + Vite SPA for the Joe chat agent. Talks to the backend
(`agent_test_backend/`) over HTTP and SSE.

## Stack

- React 19, Vite 7, TypeScript
- Zustand for state (`src/stores/`), react-i18next for EN / pt-BR (`src/i18n/`)
- Tailwind CSS 4 + Radix UI primitives (components in `src/components/ui/`)

## Getting started

```bash
npm install
npm run dev        # Vite dev server on :5173
npm run build      # tsc -b + vite build
npm run lint
npm run preview
```

The API base URL comes from `VITE_API_URL` in `.env` (this repo points it at
`http://localhost:8000`); there is no Vite proxy.

## Layout

```
src/
  components/
    chat/        # input, message list, message blocks
    sidebar/     # sessions sidebar + theme/language controls
    ui/          # primitives (button, dropdown, checkbox, textarea)
  pages/         # chatPage
  stores/        # chat, sessions, agents, theme (Zustand)
  services/      # HTTP + SSE clients
  hooks/         # useChatSession orchestration, useAutoScroll
  models/        # domain types
  i18n/          # en.json / pt.json
  lib/           # utils, formatting, message helpers
```