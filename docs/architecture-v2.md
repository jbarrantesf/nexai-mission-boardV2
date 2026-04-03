# NexAI Orchestrator V2

## Objetivo
Crear una base nueva para coordinacion multiagente donde las decisiones importantes vivan en artefactos estructurados y no solo en prompts narrativos.

## Principios
- Los agentes colaboran sobre artefactos compartidos.
- Backend y frontend trabajan contra contratos API explicitos.
- La validacion automatica corre antes de cualquier review semantico final.
- ORBIT integra y decide con evidencia, no solo con texto acumulado.

## Core Inicial
- `lib/v2/blueprint.ts`
- `lib/v2/artifacts.ts`
- `lib/v2/context.ts`
- `lib/v2/validators.ts`

## Endpoints Iniciales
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
- `GET /api/v2/sessions/[id]/office`

## Persistencia
- Si existen `NEXT_PUBLIC_SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`, el repositorio v2 usa Supabase.
- Si no existen, cae automaticamente a memoria para no bloquear desarrollo local.
- El schema sugerido vive en `supabase/schema.sql`.

## LLM
- El CEO puede elegir el modelo por proyecto.
- Si existe `ANTHROPIC_API_KEY`, las opciones Anthropic quedan habilitadas.
- Si existe `OPENAI_API_KEY`, las opciones OpenAI/Codex quedan habilitadas.
- Si el proveedor elegido no esta configurado, el flujo cae a generacion determinista.
