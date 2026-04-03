# Agent Office V3

## Objetivo
Reimaginar la experiencia del orchestrator como un producto mucho mas simple y mucho mas vivo, sin mentir sobre como colaboran realmente los agentes.

## Regla de fidelidad
- Los agentes no conversan peer-to-peer en tiempo real.
- La oficina debe representar handoffs, artefactos y eventos reales.
- Cualquier animacion futura debe nacer del estado de sesion y no de una simulacion inventada.

## Nueva UX

### 1. Launch Pad
- Brief del proyecto
- Objetivos
- Modelo global y overrides por agente
- Boton `Start Mission`

### 2. Agent Office
- Sala principal del sistema
- ORBIT al centro
- ARCH, BACK, FRONT, SEC y UX en escritorios dedicados
- Estado visible por agente:
  - tarea actual
  - modelo usado
  - modo de ejecucion
  - inputs y outputs
  - dependencias
  - ultimo evento
- Handoffs visibles como conexiones reales entre desks

### 3. Artifact Review
- Strategy
- Architecture
- Validation
- Local Build
- Repair History
- Stable Preview

## Modelo de datos minimo
- `AgentWorkspaceState`
- `AgentHandoff`
- `OfficePhaseStatus`
- `OfficeSceneState`

## Endpoint base
- `GET /api/v2/sessions/[id]/office`
  - devuelve el estado derivado de la oficina para una sesion

## MVP actual
- Vista 2D tipo sala de operaciones en `/office/[id]`
- Handoffs inferidos desde eventos reales
- Workspace por agente con estado y tarea actual

## Camino a 3D

### Fase 1
- consolidar la Agent Office 2D
- enriquecer eventos con metadata mas estructurada

### Fase 2
- migrar la escena a una oficina isometrica
- usar `react-three-fiber` y `@react-three/drei`
- mantener el panel de detalles como overlay 2D

### Fase 3
- animar handoffs
- abrir workspace expandido por agente al hacer click
- agregar replay de mision

## Decision de producto
La oficina 3D no reemplaza la verdad del orchestrator. La hace visible.
