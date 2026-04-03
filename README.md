# NexAI Orchestrator V2

Proyecto nuevo desde cero para orquestacion multiagente basada en artefactos estructurados.

## Base actual
- Next.js App Router
- Core `v2` para blueprint, contexto y validacion
- Endpoints JSON iniciales
- Persistencia dual: Supabase si hay credenciales, memoria si no
- LLM seleccionable por proyecto: Anthropic o OpenAI/Codex con fallback determinista
- Pruebas unitarias para helpers y validadores

## Endpoints
- `GET /api/v2/blueprint`
- `POST /api/v2/context`
- `POST /api/v2/validate`
- `POST /api/v2/kickoff`
- `POST /api/v2/architecture`
- `POST /api/v2/execute`
- `POST /api/v2/review`
- `POST /api/v2/run`
- `GET /api/v2/capabilities`
- `GET /api/v2/sessions`
- `GET /api/v2/sessions/[id]`

## Scripts
- `npm run dev`
- `npm run lint`
- `npm run test`
