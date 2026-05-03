# SoulSync

A web app where you upload a photo and information about a person to create an AI avatar that holds emotionally resonant conversations. Features a 3D animated avatar viewer powered by Three.js/WebGL and streaming AI chat via OpenAI.

## Architecture

**Monorepo** managed by pnpm with path-based routing via a reverse proxy:

| Artifact | Path | Description |
|----------|------|-------------|
| `artifacts/avatar-chat` | `/` | React + Vite frontend |
| `artifacts/api-server` | `/api` | Express API backend |

**Shared Libraries:**
- `lib/db` — Drizzle ORM schema + PostgreSQL connection
- `lib/api-spec` — OpenAPI contract (`openapi.yaml`)
- `lib/api-zod` — Generated Zod validation schemas
- `lib/api-client-react` — Generated React Query hooks + TypeScript types
- `lib/integrations-openai-ai-server` — OpenAI server-side integration helpers
- `lib/integrations-openai-ai-react` — OpenAI client-side React hooks

## Stack

- **Frontend:** React 18, Vite, Tailwind CSS v4, wouter (routing), TanStack Query, Three.js, @react-three/fiber, @react-three/drei, framer-motion
- **Backend:** Express, Drizzle ORM, PostgreSQL
- **AI:** OpenAI GPT-4o via Replit AI Integrations (env vars auto-provisioned)
- **Codegen:** Orval (OpenAPI → React Query hooks + Zod schemas)

## Database Schema

Three tables managed by Drizzle (`lib/db/src/schema/`):

- **avatars** — `id, name, bio, personality, interests, imageBase64, createdAt`
- **conversations** — `id, title, avatarId (FK→avatars), createdAt`
- **messages** — `id, conversationId (FK→conversations), role, content, createdAt`

## Key Implementation Notes

### AI Chat (SSE Streaming)
The chat endpoint (`POST /api/openai/conversations/:id/messages`) streams responses via Server-Sent Events. The frontend reads this manually with `fetch + ReadableStream` — do NOT use generated hooks for this endpoint. SSE format: `data: {"content": "...", "done": false}` then `data: {"done": true}`.

The AI system prompt is built from the avatar's bio, personality, and interests fields to create an in-character persona.

### 3D Avatar
`Avatar3D.tsx` uses Three.js with @react-three/fiber. It:
1. Detects WebGL availability before mounting the Canvas (headless/no-GPU environments get a 2D circular portrait fallback)
2. Renders a 3D head mesh with the avatar's photo applied as a texture
3. Adds particle effects, rim lighting (cyan + violet), and Float animation
4. Pulses/glows when the AI is speaking (`isSpeaking` prop)

### Image Upload
Photos are converted to base64 via `FileReader` in `create.tsx` and stored directly in the `imageBase64` column. The Express body parser limit is 50mb for large payloads.

### Codegen
```bash
pnpm --filter @workspace/api-spec run codegen
```
After codegen, `lib/api-zod/src/index.ts` must only contain:
```ts
export * from "./generated/api";
```
Orval sometimes overwrites this — fix manually if it breaks.

## Frontend Pages

- `/` — Home: Avatar gallery with AvatarCard grid, empty state, "Create New Avatar" button
- `/create` — Create Avatar: Photo upload (drag-and-drop) + form, auto-creates conversation on submit
- `/avatar/:id` — Chat: Split layout (3D avatar left, chat right), SSE streaming AI responses

## Environment Variables

- `DATABASE_URL` — PostgreSQL connection (Replit-managed)
- `OPENAI_API_KEY` — OpenAI key via Replit AI Integrations (auto-provisioned)
- `SESSION_SECRET` — Express session secret

## Running Locally

Workflows are managed by Replit:
- **API Server:** `pnpm --filter @workspace/api-server run dev` (port from `$PORT`)
- **Frontend:** `pnpm --filter @workspace/avatar-chat run dev` (port from `$PORT`)

## Theme

Dark space aesthetic: deep indigo/purple backgrounds (`hsl(240, 60%, 4%)`), electric cyan primary (`hsl(190, 100%, 50%)`), deep violet secondary (`hsl(270, 70%, 45%)`). Google Fonts: Outfit (sans), Space Grotesk (display).
