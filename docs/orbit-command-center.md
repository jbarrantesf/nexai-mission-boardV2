# Orbit Command Center

## Objetivo
Dar a ORBIT una capa operativa end-to-end para observar, desarrollar y monitorear el pipeline desde el brief hasta preview y despliegue, sin mezclar acciones seguras con acciones sensibles.

## Modo operativo
- `supervised-autonomous`

Significa:
- ORBIT puede ejecutar acciones seguras por sí mismo.
- ORBIT necesita aprobación explícita del CEO para acciones sensibles.

## Matriz de permisos

### Local workspace
- Nivel: `execute-safe`
- Puede:
  - leer y editar archivos
  - ejecutar lint, typecheck y build
  - levantar previews locales
  - inspeccionar procesos y logs
- Requiere aprobación:
  - borrar directorios críticos
  - sobrescribir trabajo del usuario sin confirmación

### GitHub
- Nivel: `execute-safe`
- Puede:
  - leer estado del repo
  - crear ramas de trabajo
  - preparar commits y PRs
  - inspeccionar issues y comentarios
- Requiere aprobación:
  - push a `main`
  - cerrar PRs
  - borrar ramas compartidas

### Supabase
- Nivel: `execute-sensitive`
- Puede:
  - consultar sesiones, eventos y memoria
  - validar readiness del schema
  - leer estado operativo
- Requiere aprobación:
  - migraciones destructivas
  - borrar datos
  - cambios estructurales en producción

### Vercel
- Nivel: `execute-sensitive`
- Puede:
  - inspeccionar previews
  - reactivar previews
  - preparar deploy preview
- Requiere aprobación:
  - deploy a producción
  - promoción de releases
  - cambios críticos de entorno

## Primer entregable implementado
- endpoint: `GET /api/v2/orbit/command-center`
- pantalla: `/orbit`

La v1 muestra:
- permisos de ORBIT
- estado real de conexiones
- proyectos que ORBIT puede monitorear
- guardrails operativos

## Siguiente paso natural
- añadir acciones estructuradas de ORBIT:
  - `inspectProject`
  - `resumeMission`
  - `reactivatePreview`
  - `preparePreviewDeploy`
  - `openSupabaseDiagnostics`
- y después montar el chat vivo de ORBIT encima de esta capa.
