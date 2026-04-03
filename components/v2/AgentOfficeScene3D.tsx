'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Grid, Html, OrbitControls, PerspectiveCamera } from '@react-three/drei'
import * as THREE from 'three'
import type {
  AgentWorkspaceState,
  OfficeReplayStep,
  OfficeSceneState,
  WorkflowV2AgentId,
} from '@/lib/v2/types'

const stationMap: Record<
  WorkflowV2AgentId,
  { position: [number, number, number]; scale: number; ring: number }
> = {
  orbit: { position: [0, 0, 1.55], scale: 0.96, ring: 2.05 },
  arch: { position: [0, 0, -3.85], scale: 0.72, ring: 1.22 },
  back: { position: [5.9, 0, -0.55], scale: 0.69, ring: 1.15 },
  front: { position: [-5.9, 0, -0.55], scale: 0.69, ring: 1.15 },
  sec: { position: [7.8, 0, 2.65], scale: 0.62, ring: 0.98 },
  ux: { position: [-7.8, 0, 2.65], scale: 0.62, ring: 0.98 },
}

const accentNightMap: Record<WorkflowV2AgentId, string> = {
  orbit: '#72c6ff',
  arch: '#4376ff',
  back: '#e78a2d',
  front: '#ff4e8b',
  sec: '#b970ff',
  ux: '#3fb56f',
}

const accentDayMap: Record<WorkflowV2AgentId, string> = {
  orbit: '#6f9fc6',
  arch: '#5e82b5',
  back: '#b58e63',
  front: '#bf748e',
  sec: '#907ab3',
  ux: '#6e9f86',
}

const statusGlowMap: Record<AgentWorkspaceState['status'], number> = {
  idle: 0.35,
  queued: 0.45,
  reading: 0.55,
  planning: 0.72,
  generating: 0.86,
  reviewing: 0.78,
  handoff: 0.94,
  blocked: 1,
  complete: 0.72,
}

const statusSpeedMap: Record<AgentWorkspaceState['status'], number> = {
  idle: 0.4,
  queued: 0.7,
  reading: 0.95,
  planning: 1.1,
  generating: 1.6,
  reviewing: 1.3,
  handoff: 1.9,
  blocked: 2.2,
  complete: 0.8,
}

const agentDescriptions: Record<WorkflowV2AgentId, string> = {
  orbit: 'Orquesta la mision, delega trabajo y valida que la historia del proyecto siga coherente.',
  arch: 'Traduce el brief a estructura real y mantiene la solucion dentro de lo que el scaffold puede materializar.',
  back: 'Implementa contratos, rutas y logica del lado servidor para sostener la mision.',
  front: 'Convierte los contratos en interfaz util, clara y conectada con el backend real.',
  sec: 'Vigila superficie de riesgo, dependencias y señales de seguridad antes del cierre.',
  ux: 'Refina claridad, copy, experiencia y ritmo visual cuando la mision lo requiere.',
}

function hexToRgb(hex: string): [number, number, number] {
  const safe = hex.replace('#', '')
  const value = Number.parseInt(safe, 16)
  const r = ((value >> 16) & 255) / 255
  const g = ((value >> 8) & 255) / 255
  const b = (value & 255) / 255
  return [r, g, b]
}

function accentFor(sceneMode: 'night' | 'day', agent: WorkflowV2AgentId) {
  return sceneMode === 'night' ? accentNightMap[agent] : accentDayMap[agent]
}

function formatStatus(status: AgentWorkspaceState['status']) {
  return status.replace(/(^\w|[-_]\w)/g, (chunk) => chunk.replace(/[-_]/g, '').toUpperCase())
}

function formatEventTone(level: OfficeReplayStep['level']) {
  switch (level) {
    case 'success':
      return 'text-[#9ce8c1]'
    case 'warning':
      return 'text-[#f6c68f]'
    case 'error':
      return 'text-[#ff8cae]'
    default:
      return 'text-[#9dd6ff]'
  }
}

function formatTimestamp(timestamp: string) {
  return new Intl.DateTimeFormat('es-CR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(timestamp))
}

const KEYBOARD_ORDER: WorkflowV2AgentId[] = ['ux', 'front', 'back', 'sec', 'arch', 'orbit']

function summarizeArtifacts(items: string[]) {
  if (!items.length) {
    return 'Sin artefactos explicitados todavia.'
  }

  return items.join(' · ')
}

function bubbleText(workspace: AgentWorkspaceState, replayStep?: OfficeReplayStep) {
  if (replayStep && replayStep.agent === workspace.agent) {
    return {
      title: replayStep.title,
      detail: replayStep.message,
    }
  }

  return {
    title: workspace.lastEventTitle ?? workspace.currentTask,
    detail: workspace.lastEventMessage ?? workspace.currentTask,
  }
}

function ReplayHud({
  timeline,
  replayIndex,
  replayRunning,
  onToggle,
  sceneMode,
}: {
  timeline: OfficeReplayStep[]
  replayIndex: number
  replayRunning: boolean
  onToggle: () => void
  sceneMode: 'night' | 'day'
}) {
  const current = timeline[replayIndex]

  if (!current) return null

  return (
    <div
      className={`absolute right-5 top-5 z-10 flex w-[min(460px,calc(100%-7rem))] items-center gap-3 overflow-hidden rounded-full px-3 py-2 shadow-[0_16px_36px_rgba(0,0,0,0.18)] backdrop-blur-xl ${
        sceneMode === 'night'
          ? 'border border-white/10 bg-[rgba(4,10,15,0.62)] text-white'
          : 'border border-[#a8c7ea] bg-[rgba(245,250,255,0.86)] text-[#12263a]'
      }`}
    >
      <span
        className={`rounded-full px-2.5 py-1 font-mono text-[8px] uppercase tracking-[0.18em] ${
          sceneMode === 'night'
            ? 'border border-[#8dd8ff44] bg-[#8dd8ff14] text-[#b7ebff]'
            : 'border border-[#9bc4eb] bg-[#d8eeff] text-[#245c83]'
        }`}
      >
        Replay
      </span>
      <span className={`font-mono text-[8px] uppercase tracking-[0.16em] ${sceneMode === 'night' ? 'text-white/44' : 'text-[#49627d]'}`}>
        {current.agent} · {current.stage}
      </span>
      <p className={`min-w-0 flex-1 truncate text-[10px] ${formatEventTone(current.level)}`}>
        {current.title}: {current.message}
      </p>
      <button
        type="button"
        onClick={onToggle}
        className={`rounded-full border px-2 py-1 font-mono text-[8px] uppercase tracking-[0.14em] transition ${
          sceneMode === 'night'
            ? 'border-white/12 text-white/66 hover:bg-white/8 hover:text-white'
            : 'border-[#b3c9df] text-[#3d5875] hover:bg-white/70 hover:text-[#0f2236]'
        }`}
      >
        {replayRunning ? 'Pause' : 'Play'}
      </button>
    </div>
  )
}

function SceneModeToggle({
  mode,
  onToggle,
}: {
  mode: 'night' | 'day'
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`absolute left-5 top-5 z-10 rounded-full px-3 py-2 font-mono text-[9px] uppercase tracking-[0.18em] shadow-[0_16px_36px_rgba(0,0,0,0.18)] backdrop-blur-xl transition ${
        mode === 'night'
          ? 'border border-white/10 bg-[rgba(4,10,15,0.62)] text-white/74 hover:bg-white/8 hover:text-white'
          : 'border border-[#a8c7ea] bg-[rgba(245,250,255,0.86)] text-[#264762] hover:bg-white hover:text-[#0f2236]'
      }`}
    >
      {mode === 'night' ? 'Cambiar a dia' : 'Cambiar a noche'}
    </button>
  )
}

function CameraRig({
  focusAgent,
  controlsRef,
  motionEnabled,
  sceneMode,
}: {
  focusAgent: WorkflowV2AgentId
  controlsRef: React.RefObject<any>
  motionEnabled: boolean
  sceneMode: 'night' | 'day'
}) {
  const { camera } = useThree()
  const focus = stationMap[focusAgent].position

  useFrame(() => {
    const desiredTarget = new THREE.Vector3(focus[0] * 0.22, 0.24, focus[2] * 0.14 + 0.15)
    const desiredCamera = new THREE.Vector3(
      focus[0] * (motionEnabled ? 0.08 : 0.03),
      sceneMode === 'night' ? 11.8 : 12.6,
      (sceneMode === 'night' ? 17.6 : 18.9) + Math.abs(focus[0]) * 0.04 - focus[2] * 0.06,
    )

    camera.position.lerp(desiredCamera, motionEnabled ? 0.03 : 0.06)

    if (controlsRef.current) {
      controlsRef.current.target.lerp(desiredTarget, motionEnabled ? 0.045 : 0.08)
      controlsRef.current.update()
    } else {
      camera.lookAt(desiredTarget)
    }
  })

  return null
}

function WorkspaceOverlay({
  workspace,
  replayStep,
  onClose,
}: {
  workspace: AgentWorkspaceState
  replayStep?: OfficeReplayStep
  onClose: () => void
}) {
  return (
    <div className="absolute inset-x-6 bottom-6 z-10 mx-auto max-w-[860px] overflow-hidden rounded-[1.35rem] border border-white/12 bg-[linear-gradient(180deg,rgba(4,9,15,0.82),rgba(7,16,23,0.88))] text-white shadow-[0_24px_70px_rgba(0,0,0,0.45)] backdrop-blur-xl">
      <div
        className="absolute inset-x-0 top-0 h-24 opacity-70"
        style={{
          background: `radial-gradient(circle at top, ${accentNightMap[workspace.agent]}55, transparent 60%)`,
        }}
      />
      <div className="relative max-h-[26vh] overflow-y-auto p-4 md:p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-white/48">Workspace expandido</p>
            <h3 className="mt-3 text-xl font-semibold">
              {workspace.label} <span className="text-white/42">/ {workspace.role}</span>
            </h3>
            <p className="mt-2 text-xs leading-5 text-white/68">{agentDescriptions[workspace.agent]}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-white/12 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.22em] text-white/64 transition hover:bg-white/8 hover:text-white"
          >
            Cerrar
          </button>
        </div>

        {replayStep ? (
          <div className="mt-4 rounded-[1.1rem] border border-[#84d3ff33] bg-[#84d3ff0d] p-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#96d6ff]">Replay activo</p>
            <p className="mt-2 text-xs leading-5 text-white/78">{replayStep.title}: {replayStep.message.slice(0, 150)}</p>
          </div>
        ) : null}

        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <div className="rounded-[1.1rem] border border-white/10 bg-white/4 p-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/44">Estado</p>
            <p className="mt-2 text-sm font-medium">{formatStatus(workspace.status)}</p>
            <p className="mt-1 text-xs text-white/58">Fase {workspace.stage}</p>
          </div>
          <div className="rounded-[1.1rem] border border-white/10 bg-white/4 p-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/44">Modelo</p>
            <p className="mt-2 text-sm font-medium">{workspace.modelLabel ?? 'Sin modelo'}</p>
            <p className="mt-1 text-xs text-white/58">{workspace.executionMode ?? 'n/a'}</p>
          </div>
          <div className="rounded-[1.1rem] border border-white/10 bg-white/4 p-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/44">Entradas</p>
            <p className="mt-2 text-xs leading-5 text-white/76">{summarizeArtifacts(workspace.inputs)}</p>
          </div>
          <div className="rounded-[1.1rem] border border-white/10 bg-white/4 p-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/44">Salidas</p>
            <p className="mt-2 text-xs leading-5 text-white/76">{summarizeArtifacts(workspace.outputs)}</p>
          </div>
        </div>

        <div className="mt-3 rounded-[1.1rem] border border-white/10 bg-white/4 p-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/44">Tarea actual</p>
          <p className="mt-2 text-xs leading-5 text-white/76">{workspace.currentTask}</p>
        </div>

        <div className="mt-3 grid gap-3 xl:grid-cols-[1fr_1fr_1.15fr]">
          <div className="rounded-[1.1rem] border border-white/10 bg-white/4 p-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/44">Snapshots</p>
            <div className="mt-2 space-y-2">
              {[...workspace.inputDetails, ...workspace.outputDetails].slice(0, 2).map((item) => (
                <div key={`${workspace.agent}-${item.key}`} className="rounded-[0.95rem] border border-white/8 bg-black/18 p-2.5">
                  <p className="text-xs font-medium text-white">{item.title}</p>
                  <p className="mt-1 text-xs text-white/68">{item.summary}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[1.1rem] border border-white/10 bg-white/4 p-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/44">Handoff targets</p>
            <p className="mt-2 text-xs leading-5 text-white/76">
              {workspace.handoffTargets.length
                ? workspace.handoffTargets.map((item) => item.toUpperCase()).join(' · ')
                : 'Sin handoff pendiente'}
            </p>
            <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.22em] text-white/44">Memoria</p>
            <p className="mt-2 text-xs leading-5 text-white/76">{workspace.lastEventTitle ?? 'Sin memoria inmediata.'}</p>
          </div>

          <div className="rounded-[1.1rem] border border-white/10 bg-white/4 p-3">
            <div className="flex items-center justify-between gap-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/44">Diff principal</p>
              <span className="text-[10px] uppercase tracking-[0.18em] text-white/34">impacto</span>
            </div>
            <div className="mt-2 space-y-2">
              {workspace.artifactDiffs.length ? (
                workspace.artifactDiffs.slice(0, 1).map((diff) => (
                  <article key={diff.title} className="rounded-[0.95rem] border border-white/8 bg-black/18 p-2.5">
                    <h4 className="text-xs font-semibold text-white">{diff.title}</h4>
                    <p className="mt-1 text-xs leading-5 text-white/72">Antes: {diff.before}</p>
                    <p className="mt-1 text-xs leading-5 text-white/72">Despues: {diff.after}</p>
                    <p className="mt-2 text-xs leading-5 text-[#8fd7c5]">{diff.impact}</p>
                  </article>
                ))
              ) : (
                <div className="rounded-[0.95rem] border border-dashed border-white/12 bg-white/4 p-3 text-xs text-white/58">
                  Sin diff estructurado disponible.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function AgentStation({
  workspace,
  selected,
  active,
  replayFocused,
  replayStep,
  motionEnabled,
  sceneMode,
  onSelect,
}: {
  workspace: AgentWorkspaceState
  selected: boolean
  active: boolean
  replayFocused: boolean
  replayStep?: OfficeReplayStep
  motionEnabled: boolean
  sceneMode: 'night' | 'day'
  onSelect: (agent: WorkflowV2AgentId) => void
}) {
  const station = stationMap[workspace.agent]
  const color = accentFor(sceneMode, workspace.agent)
  const [r, g, b] = hexToRgb(color)
  const glow = statusGlowMap[workspace.status]
  const speed = statusSpeedMap[workspace.status]
  const bubble = bubbleText(workspace, replayStep)
  const ringRef = useRef<THREE.Mesh>(null)
  const innerRef = useRef<THREE.Mesh>(null)
  const avatarRef = useRef<THREE.Group>(null)
  const beaconRef = useRef<THREE.Mesh>(null)
  const monitorRef = useRef<THREE.Mesh>(null)
  const deskCoreRef = useRef<THREE.Mesh>(null)
  const groupRef = useRef<THREE.Group>(null)
  const deskShelfRef = useRef<THREE.Mesh>(null)
  const avatarBodyRef = useRef<THREE.Mesh>(null)
  const avatarHeadRef = useRef<THREE.Mesh>(null)
  const beaconMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.88,
      }),
    [color],
  )

  useEffect(() => {
    return () => {
      beaconMaterial.dispose()
    }
  }, [beaconMaterial])

  useFrame((state) => {
    if (!motionEnabled) {
      if (ringRef.current) {
        const material = ringRef.current.material as THREE.MeshBasicMaterial
        ringRef.current.scale.set(active ? 1.12 : 1, active ? 1.12 : 1, 1)
        material.opacity = active ? 0.64 : selected ? 0.42 : 0.16
      }

      if (innerRef.current) {
        const material = innerRef.current.material as THREE.MeshBasicMaterial
        innerRef.current.scale.setScalar(1)
        material.opacity = active ? 0.18 : 0.04
      }

      if (avatarRef.current) {
        avatarRef.current.position.y = 1.18
      }

      if (beaconRef.current) {
        beaconRef.current.position.y = 1.8
        beaconRef.current.scale.set(1, 1, 1)
        beaconMaterial.opacity = active ? 0.72 : 0.16
      }

      if (monitorRef.current) {
        const material = monitorRef.current.material as THREE.MeshStandardMaterial
        material.emissiveIntensity = active ? 0.3 : 0.06
        material.opacity = active ? 1 : 0.68
        material.transparent = !active
      }

      if (deskCoreRef.current) {
        const material = deskCoreRef.current.material as THREE.MeshStandardMaterial
        material.emissiveIntensity = active ? 0.04 : 0
        material.opacity = active ? 1 : 0.78
        material.transparent = !active
      }

      if (deskShelfRef.current) {
        const material = deskShelfRef.current.material as THREE.MeshStandardMaterial
        material.opacity = active ? 1 : 0.78
        material.transparent = !active
      }

      if (avatarBodyRef.current) {
        const material = avatarBodyRef.current.material as THREE.MeshStandardMaterial
        material.emissiveIntensity = active ? 0.2 : 0.06
        material.opacity = active ? 1 : 0.65
        material.transparent = !active
      }

      if (avatarHeadRef.current) {
        const material = avatarHeadRef.current.material as THREE.MeshStandardMaterial
        material.emissiveIntensity = active ? 0.48 : 0.12
        material.opacity = active ? 1 : 0.72
        material.transparent = !active
      }

      if (groupRef.current) {
        groupRef.current.position.y = 0
      }

      return
    }

    const elapsed = state.clock.getElapsedTime()
    const pulse = (Math.sin(elapsed * speed * 1.8) + 1) / 2
    const shimmer = (Math.sin(elapsed * speed * 3.2 + station.position[0]) + 1) / 2
    const selectedBoost = selected ? 0.24 : 0
    const activeBoost = active ? 0.14 : 0
    const replayBoost = replayFocused ? 0.22 : 0
    const inactivePenalty = !active && !selected && !replayFocused ? 0.42 : 0

    if (ringRef.current) {
      const activeHalo = active ? 0.18 : 0
      const scale = 1 + pulse * 0.08 + selectedBoost + replayBoost * 0.3 + activeHalo
      ringRef.current.scale.set(scale, scale, 1)
      const material = ringRef.current.material as THREE.MeshBasicMaterial
      material.opacity = Math.max(
        0.1,
        0.4 + glow * 0.16 + pulse * 0.18 + selectedBoost + replayBoost + activeHalo * 0.8 - inactivePenalty,
      )
    }

    if (innerRef.current) {
      const material = innerRef.current.material as THREE.MeshBasicMaterial
      material.opacity = Math.max(0.03, 0.08 + pulse * 0.08 + activeBoost + replayBoost * 0.3 - inactivePenalty * 0.2)
      innerRef.current.scale.setScalar(1 + pulse * 0.03)
    }

    if (avatarRef.current) {
      avatarRef.current.position.y = 1.18 + Math.sin(elapsed * (speed + 0.35)) * 0.06
      avatarRef.current.rotation.y += 0.008 + speed * 0.0012
    }

    if (beaconRef.current) {
      beaconRef.current.position.y = 1.8 + pulse * 0.16
      beaconRef.current.scale.x = 1 + shimmer * 0.34 + selectedBoost * 0.6 + replayBoost * 0.5 + activeBoost * 0.5
      beaconRef.current.scale.z = 1 + pulse * 0.18 + activeBoost * 0.25
      beaconMaterial.opacity = Math.max(
        0.18,
        0.56 + pulse * 0.24 + activeBoost + selectedBoost + replayBoost - inactivePenalty * 0.8,
      )
    }

    if (monitorRef.current) {
      const material = monitorRef.current.material as THREE.MeshStandardMaterial
      material.emissiveIntensity = Math.max(
        0.05,
        0.24 + glow * 0.28 + shimmer * 0.26 + selectedBoost + replayBoost - inactivePenalty * 0.35,
      )
      material.opacity = 1 - inactivePenalty * 0.35
      material.transparent = inactivePenalty > 0
    }

    if (deskCoreRef.current) {
      const material = deskCoreRef.current.material as THREE.MeshStandardMaterial
      material.emissiveIntensity = Math.max(0, 0.02 + pulse * 0.04 + replayBoost * 0.1 - inactivePenalty * 0.05)
      material.opacity = 1 - inactivePenalty * 0.28
      material.transparent = inactivePenalty > 0
    }

    if (deskShelfRef.current) {
      const material = deskShelfRef.current.material as THREE.MeshStandardMaterial
      material.opacity = 1 - inactivePenalty * 0.28
      material.transparent = inactivePenalty > 0
    }

    if (avatarBodyRef.current) {
      const material = avatarBodyRef.current.material as THREE.MeshStandardMaterial
      material.emissiveIntensity = Math.max(0.04, 0.18 + glow * 0.18 - inactivePenalty * 0.12)
      material.opacity = 1 - inactivePenalty * 0.4
      material.transparent = inactivePenalty > 0
    }

    if (avatarHeadRef.current) {
      const material = avatarHeadRef.current.material as THREE.MeshStandardMaterial
      material.emissiveIntensity = Math.max(0.08, 0.4 + glow * 0.5 - inactivePenalty * 0.2)
      material.opacity = 1 - inactivePenalty * 0.35
      material.transparent = inactivePenalty > 0
    }

    if (groupRef.current) {
      groupRef.current.position.y = Math.sin(elapsed * 0.6 + station.position[2]) * 0.02
    }
  })

  return (
    <group
      ref={groupRef}
      position={station.position}
      scale={station.scale}
      onClick={(event) => {
        event.stopPropagation()
        onSelect(workspace.agent)
      }}
      onPointerOver={() => {
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'default'
      }}
    >
      {(selected || (motionEnabled && active)) ? (
        <Html position={[0, 1.92, 0.08]} center distanceFactor={11}>
          <div className={`rounded-[0.75rem] border px-2 py-1.5 text-[#0d171d] shadow-[0_12px_28px_rgba(0,0,0,0.16)] backdrop-blur-xl ${
            active && !selected
              ? sceneMode === 'night'
                ? 'w-[116px] border-[#8dd8ff66] bg-[linear-gradient(180deg,rgba(183,229,255,0.94),rgba(234,247,255,0.92))]'
                : 'w-[116px] border-[#9fc9ec] bg-[linear-gradient(180deg,rgba(237,248,255,0.96),rgba(217,237,255,0.94))]'
              : sceneMode === 'night'
                ? 'w-[136px] border-white/14 bg-[linear-gradient(180deg,rgba(255,255,255,0.94),rgba(246,241,234,0.92))]'
                : 'w-[136px] border-[#d7e4f0] bg-[linear-gradient(180deg,rgba(255,255,255,0.96),rgba(244,248,252,0.94))]'
          }`}>
            <p className={`font-mono text-[7px] uppercase tracking-[0.18em] ${sceneMode === 'night' ? 'text-[#46636d]' : 'text-[#5b7590]'}`}>
              {active && !selected ? `${workspace.label} · activo` : `${workspace.label} · pensamiento operativo`}
            </p>
            <p className="mt-1 text-[10px] font-semibold leading-3.5">
              {(active && !selected ? workspace.currentTask : bubble.title).slice(0, 24)}
            </p>
            {selected ? (
              <p className={`mt-0.5 text-[8px] leading-3 ${sceneMode === 'night' ? 'text-black/62' : 'text-[#40566d]'}`}>{bubble.detail.slice(0, 28)}</p>
            ) : null}
            <div className={`absolute left-1/2 top-full h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border-r border-b ${
              active && !selected
                ? sceneMode === 'night'
                  ? 'border-[#8dd8ff66] bg-[rgba(234,247,255,0.92)]'
                  : 'border-[#9fc9ec] bg-[rgba(227,242,255,0.95)]'
                : sceneMode === 'night'
                  ? 'border-white/14 bg-[rgba(246,241,234,0.9)]'
                  : 'border-[#d7e4f0] bg-[rgba(244,248,252,0.95)]'
            }`} />
          </div>
        </Html>
      ) : null}

      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <ringGeometry args={[station.ring, station.ring + 0.16, 64]} />
        <meshBasicMaterial color={color} transparent opacity={0.72} />
      </mesh>

      <mesh ref={innerRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <circleGeometry args={[station.ring - 0.08, 48]} />
        <meshBasicMaterial color={color} transparent opacity={0.12} />
      </mesh>

      <mesh ref={deskCoreRef} position={[0, 0.52, 0.06]}>
        <boxGeometry args={[1.5, 0.1, 0.84]} />
        <meshStandardMaterial
          color={sceneMode === 'night' ? '#060b12' : '#d7e4f0'}
          emissive={sceneMode === 'night' ? '#0d1320' : '#b8d1ea'}
          metalness={sceneMode === 'night' ? 0.32 : 0.12}
          roughness={sceneMode === 'night' ? 0.34 : 0.66}
        />
      </mesh>

      <mesh ref={deskShelfRef} position={[0, 0.49, -0.12]}>
        <boxGeometry args={[0.92, 0.06, 0.22]} />
        <meshStandardMaterial
          color={sceneMode === 'night' ? '#02060d' : '#c8d8e8'}
          metalness={sceneMode === 'night' ? 0.22 : 0.1}
          roughness={sceneMode === 'night' ? 0.48 : 0.72}
        />
      </mesh>

      {[-0.58, 0.58].map((x) =>
        [-0.3, 0.3].map((z) => (
          <mesh key={`${workspace.agent}-${x}-${z}`} position={[x, 0.2, z]}>
            <boxGeometry args={[0.06, 0.62, 0.06]} />
            <meshStandardMaterial color={sceneMode === 'night' ? '#04070b' : '#73879c'} metalness={0.12} roughness={0.6} />
          </mesh>
        )),
      )}

      <mesh position={[0, 0.28, 0.28]}>
        <boxGeometry args={[0.52, 0.08, 0.18]} />
        <meshStandardMaterial color={sceneMode === 'night' ? '#05080d' : '#90a8bf'} metalness={0.08} roughness={0.72} />
      </mesh>

      <mesh ref={monitorRef} position={[0, 1.04, -0.07]}>
        <boxGeometry args={[0.64, 0.42, 0.08]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.25 + glow * 0.35} roughness={0.28} />
      </mesh>

      <mesh position={[0, 0.75, -0.07]}>
        <boxGeometry args={[0.06, 0.22, 0.06]} />
        <meshStandardMaterial color={sceneMode === 'night' ? '#06080d' : '#7f97b0'} />
      </mesh>

      <group ref={avatarRef} position={[0, 1.18, 0.16]}>
        <mesh ref={avatarBodyRef} position={[0, -0.08, 0]}>
          <boxGeometry args={[0.22, 0.28, 0.16]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.18 + glow * 0.18} metalness={0.12} roughness={0.38} />
        </mesh>
        <mesh ref={avatarHeadRef} position={[0, 0.18, 0]}>
          <sphereGeometry args={[0.14, 24, 24]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.4 + glow * 0.5} metalness={0.16} roughness={0.24} />
        </mesh>
      </group>

      <mesh ref={beaconRef} position={[0, 1.8, 0.16]} material={beaconMaterial}>
        <boxGeometry args={[0.82, 0.03, 0.16]} />
      </mesh>

      <pointLight color={[r, g, b]} intensity={3.1 + glow * 2.8 + (selected ? 1.4 : 0) + (replayFocused ? 1.2 : 0) + (active ? 1.6 : 0)} distance={6.6} position={[0, 1.9, 0.15]} />
    </group>
  )
}

function EnergyTrail({
  from,
  to,
  color,
  emphasized,
  replayFocused,
  motionEnabled,
  sceneMode,
}: {
  from: WorkflowV2AgentId
  to: WorkflowV2AgentId
  color: string
  emphasized: boolean
  replayFocused: boolean
  motionEnabled: boolean
  sceneMode: 'night' | 'day'
}) {
  const origin = stationMap[from].position
  const destination = stationMap[to].position
  const curve = useMemo(() => {
    const start = new THREE.Vector3(origin[0], 0.06, origin[2])
    const end = new THREE.Vector3(destination[0], 0.06, destination[2])
    const lift = replayFocused ? 0.56 : emphasized ? 0.42 : 0.26
    const mid = new THREE.Vector3((origin[0] + destination[0]) / 2, lift, (origin[2] + destination[2]) / 2)
    return new THREE.CatmullRomCurve3([start, mid, end])
  }, [destination, emphasized, origin, replayFocused])
  const pulseRef = useRef<THREE.Mesh>(null)
  const tubeRef = useRef<THREE.Mesh>(null)
  const [r, g, b] = hexToRgb(color)
  const baseMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: sceneMode === 'night' ? (replayFocused ? 0.54 : emphasized ? 0.34 : 0.18) : replayFocused ? 0.46 : emphasized ? 0.28 : 0.14,
      }),
    [color, emphasized, replayFocused, sceneMode],
  )
  const pulseMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.96,
      }),
    [color],
  )

  useEffect(() => {
    return () => {
      baseMaterial.dispose()
      pulseMaterial.dispose()
    }
  }, [baseMaterial, pulseMaterial])

  useFrame((state) => {
    if (!motionEnabled) {
      if (pulseRef.current) {
        pulseRef.current.scale.setScalar(0.0001)
      }

      if (tubeRef.current) {
        const material = tubeRef.current.material as THREE.MeshBasicMaterial
        material.opacity =
          sceneMode === 'night'
            ? replayFocused
              ? 0.28
              : emphasized
                ? 0.16
                : 0.06
            : replayFocused
              ? 0.22
              : emphasized
                ? 0.12
                : 0.05
      }

      return
    }

    const elapsed = state.clock.getElapsedTime()
    const speed = replayFocused ? 0.54 : emphasized ? 0.34 : 0.2
    const travel = (elapsed * speed + Math.abs(origin[0]) * 0.03) % 1
    const point = curve.getPointAt(travel)

    if (pulseRef.current) {
      pulseRef.current.position.copy(point)
      const scale = replayFocused ? 1.55 : emphasized ? 1.22 : 0.9
      const flicker = 1 + Math.sin(elapsed * 8) * 0.2
      pulseRef.current.scale.setScalar(scale * flicker)
    }

    if (tubeRef.current) {
      const material = tubeRef.current.material as THREE.MeshBasicMaterial
      material.opacity =
        (sceneMode === 'night' ? (replayFocused ? 0.44 : emphasized ? 0.24 : 0.12) : replayFocused ? 0.32 : emphasized ? 0.18 : 0.1) +
        (Math.sin(elapsed * 3.5) + 1) * (sceneMode === 'night' ? 0.05 : 0.03)
    }
  })

  return (
    <group>
      <mesh ref={tubeRef} material={baseMaterial}>
        <tubeGeometry args={[curve, 48, replayFocused ? 0.048 : emphasized ? 0.034 : 0.02, 12, false]} />
      </mesh>
      <mesh ref={pulseRef} material={pulseMaterial}>
        <sphereGeometry args={[replayFocused ? 0.14 : emphasized ? 0.11 : 0.07, 18, 18]} />
      </mesh>
      <pointLight color={[r, g, b]} intensity={sceneMode === 'night' ? (replayFocused ? 2.4 : emphasized ? 1.4 : 0.8) : replayFocused ? 1.3 : emphasized ? 0.8 : 0.45} distance={sceneMode === 'night' ? 2.7 : 2.1} position={[(origin[0] + destination[0]) / 2, replayFocused ? 0.62 : emphasized ? 0.46 : 0.3, (origin[2] + destination[2]) / 2]} />
    </group>
  )
}

function ConnectionTrails({
  office,
  selectedAgent,
  replayStep,
  motionEnabled,
  sceneMode,
}: {
  office: OfficeSceneState
  selectedAgent?: WorkflowV2AgentId
  replayStep?: OfficeReplayStep
  motionEnabled: boolean
  sceneMode: 'night' | 'day'
}) {
  const fallbackLinks: Array<[WorkflowV2AgentId, WorkflowV2AgentId, string]> = [
    ['orbit', 'arch', accentFor(sceneMode, 'orbit')],
    ['arch', 'back', accentFor(sceneMode, 'arch')],
    ['arch', 'front', accentFor(sceneMode, 'arch')],
    ['back', 'front', accentFor(sceneMode, 'back')],
    ['front', 'orbit', accentFor(sceneMode, 'front')],
    ['sec', 'back', accentFor(sceneMode, 'sec')],
  ]

  const handoffLinks = useMemo(() => {
    const map = new Map<string, { from: WorkflowV2AgentId; to: WorkflowV2AgentId; color: string; emphasized: boolean }>()

    const seedLinks = office.handoffs.length
      ? office.handoffs.map((handoff) => ({
          from: handoff.from,
          to: handoff.to,
          color: accentFor(sceneMode, handoff.from),
          emphasized: motionEnabled && (handoff.to === office.activeAgent || handoff.from === office.activeAgent),
        }))
      : fallbackLinks.map(([from, to, color]) => ({
          from,
          to,
          color,
          emphasized: motionEnabled && (from === office.activeAgent || to === office.activeAgent),
        }))

    seedLinks.forEach((link) => {
      map.set(`${link.from}-${link.to}`, link)
    })

    return Array.from(map.values())
  }, [office.activeAgent, office.handoffs, motionEnabled, sceneMode])

  return (
    <group>
      {handoffLinks.map((link) => {
        const selected = link.from === selectedAgent || link.to === selectedAgent
        const replayFocused =
          replayStep && replayStep.handoffTarget
            ? replayStep.agent === link.from && replayStep.handoffTarget === link.to
            : replayStep
              ? replayStep.agent === link.from || replayStep.agent === link.to
              : false

        return (
          <EnergyTrail
            key={`${link.from}-${link.to}`}
            from={link.from}
            to={link.to}
            color={replayFocused ? '#9fd7ff' : selected ? '#ffffff' : link.color}
            emphasized={selected || link.emphasized}
            replayFocused={Boolean(replayFocused)}
            motionEnabled={motionEnabled}
            sceneMode={sceneMode}
          />
        )
      })}
    </group>
  )
}

function WorkspaceQuickSwitch({
  workspaces,
  selectedAgent,
  onSelect,
  sceneMode,
}: {
  workspaces: AgentWorkspaceState[]
  selectedAgent?: WorkflowV2AgentId
  onSelect: (agent: WorkflowV2AgentId) => void
  sceneMode: 'night' | 'day'
}) {
  return (
    <div className="absolute left-5 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-2">
      {workspaces.map((workspace) => {
        const selected = workspace.agent === selectedAgent
        return (
          <button
            key={workspace.agent}
            type="button"
            onClick={() => onSelect(workspace.agent)}
            className={`rounded-full border px-3 py-2 font-mono text-[9px] uppercase tracking-[0.18em] transition ${
              selected
                ? sceneMode === 'night'
                  ? 'border-[#9bd9ff66] bg-[#85d7ff20] text-white shadow-[0_0_24px_rgba(114,198,255,0.18)]'
                  : 'border-[#8bb9e6] bg-[rgba(173,217,255,0.55)] text-[#10273f] shadow-[0_0_24px_rgba(122,182,234,0.2)]'
                : sceneMode === 'night'
                  ? 'border-white/10 bg-[rgba(5,10,16,0.42)] text-white/52 hover:bg-white/8 hover:text-white/90'
                  : 'border-[#b7cde2] bg-[rgba(246,250,255,0.78)] text-[#49627d] hover:bg-white hover:text-[#10273f]'
            }`}
          >
            {workspace.label}
          </button>
        )
      })}
    </div>
  )
}

export function AgentOfficeScene3D({
  office,
  isLive = true,
}: {
  office: OfficeSceneState
  isLive?: boolean
}) {
  const [selectedAgent, setSelectedAgent] = useState<WorkflowV2AgentId>(office.activeAgent)
  const [workspaceOpen, setWorkspaceOpen] = useState(false)
  const [replayIndex, setReplayIndex] = useState(() => Math.max(office.replayTimeline.length - 1, 0))
  const [replayRunning, setReplayRunning] = useState(isLive)
  const [sceneMode, setSceneMode] = useState<'night' | 'day'>('night')
  const controlsRef = useRef<any>(null)

  useEffect(() => {
    setSelectedAgent(office.activeAgent)
    setReplayIndex(Math.max(office.replayTimeline.length - 1, 0))
    setWorkspaceOpen(false)
    setReplayRunning(isLive)
  }, [office.activeAgent, office.replayTimeline.length, office.sessionId, isLive])

  useEffect(() => {
    if (!isLive || !replayRunning || office.replayTimeline.length <= 1) return

    const timer = window.setInterval(() => {
      setReplayIndex((current) => (current + 1) % office.replayTimeline.length)
    }, 2600)

    return () => window.clearInterval(timer)
  }, [office.replayTimeline.length, replayRunning, isLive])

  const replayStep = isLive ? office.replayTimeline[replayIndex] : undefined
  const focusedAgent = workspaceOpen ? selectedAgent : replayStep?.agent ?? selectedAgent ?? office.activeAgent
  const selectedWorkspace =
    office.workspaces.find((workspace) => workspace.agent === selectedAgent) ?? office.workspaces[0]

  useEffect(() => {
    function selectRelative(step: number) {
      const currentIndex = KEYBOARD_ORDER.indexOf(selectedAgent)
      const nextIndex = currentIndex === -1 ? 0 : (currentIndex + step + KEYBOARD_ORDER.length) % KEYBOARD_ORDER.length
      setSelectedAgent(KEYBOARD_ORDER[nextIndex])
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return

      if (event.key === 'ArrowLeft' || event.key.toLowerCase() === 'a') {
        event.preventDefault()
        selectRelative(-1)
      } else if (event.key === 'ArrowRight' || event.key.toLowerCase() === 'd') {
        event.preventDefault()
        selectRelative(1)
      } else if (event.key === 'ArrowUp' || event.key.toLowerCase() === 'w') {
        event.preventDefault()
        setSelectedAgent('arch')
      } else if (event.key === 'ArrowDown' || event.key.toLowerCase() === 's') {
        event.preventDefault()
        setSelectedAgent('orbit')
      } else if (event.key === 'Enter') {
        event.preventDefault()
        setWorkspaceOpen(true)
      } else if (event.key === 'Escape') {
        setWorkspaceOpen(false)
      } else if (event.key.toLowerCase() === 't') {
        setSceneMode((current) => (current === 'night' ? 'day' : 'night'))
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedAgent])

  return (
    <div className="office-stage border border-white/8 shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_24px_60px_rgba(8,16,18,0.36)]">
      <SceneModeToggle
        mode={sceneMode}
        onToggle={() => setSceneMode((current) => (current === 'night' ? 'day' : 'night'))}
      />
      <WorkspaceQuickSwitch
        workspaces={office.workspaces}
        selectedAgent={workspaceOpen ? selectedWorkspace.agent : undefined}
        sceneMode={sceneMode}
        onSelect={(agent) => {
          setSelectedAgent(agent)
          setWorkspaceOpen(true)
        }}
      />
      {isLive && office.replayTimeline.length > 1 ? (
        <ReplayHud
          timeline={office.replayTimeline}
          replayIndex={replayIndex}
          replayRunning={replayRunning}
          sceneMode={sceneMode}
          onToggle={() => setReplayRunning((current) => !current)}
        />
      ) : null}

      <Canvas
        dpr={[1, 1.8]}
        gl={{ antialias: true }}
        onPointerMissed={() => {
          setSelectedAgent(office.activeAgent)
          setWorkspaceOpen(false)
        }}
      >
        <color attach="background" args={[sceneMode === 'night' ? '#01040a' : '#edf5fc']} />
        <fog attach="fog" args={[sceneMode === 'night' ? '#01040a' : '#edf5fc', sceneMode === 'night' ? 11 : 16, sceneMode === 'night' ? 34 : 48]} />

        <PerspectiveCamera makeDefault position={[0, sceneMode === 'night' ? 11.8 : 12.6, sceneMode === 'night' ? 17.6 : 18.9]} fov={sceneMode === 'night' ? 28 : 30} />
        <CameraRig focusAgent={focusedAgent} controlsRef={controlsRef} motionEnabled={isLive} sceneMode={sceneMode} />
        <OrbitControls
          ref={controlsRef}
          enablePan={true}
          panSpeed={0.55}
          enableZoom={true}
          zoomSpeed={0.55}
          minDistance={14}
          maxDistance={24}
          minPolarAngle={0.7}
          maxPolarAngle={0.92}
          minAzimuthAngle={-0.62}
          maxAzimuthAngle={0.62}
          target={[0, 0.24, 0.15]}
        />

        <ambientLight intensity={sceneMode === 'night' ? 0.3 : 1.15} />
        <spotLight position={[0, 11, 2]} angle={0.34} penumbra={1} intensity={sceneMode === 'night' ? 28 : 16} color={sceneMode === 'night' ? '#79a8ff' : '#fffaf0'} />
        <pointLight position={[0, 6, -7]} intensity={sceneMode === 'night' ? 4.3 : 0.9} color={sceneMode === 'night' ? '#1631a6' : '#c6dcf6'} />
        <pointLight position={[0, 2.2, 9.5]} intensity={sceneMode === 'night' ? 2.6 : 0.7} color={sceneMode === 'night' ? '#1d6c95' : '#f4fbff'} />
        {sceneMode === 'day' ? (
          <>
            <directionalLight position={[6, 14, 8]} intensity={2.2} color="#fff7ea" />
            <directionalLight position={[-8, 10, -4]} intensity={1.1} color="#d3e8ff" />
            <directionalLight position={[0, 8, 14]} intensity={0.65} color="#ffffff" />
          </>
        ) : null}

        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0.25]}>
          <planeGeometry args={[46, 32]} />
          <meshStandardMaterial color={sceneMode === 'night' ? '#020812' : '#f3f8fd'} roughness={0.97} metalness={0.04} />
        </mesh>

        {sceneMode === 'day' ? (
          <group>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0.25]}>
              <circleGeometry args={[5.05, 72]} />
              <meshStandardMaterial color="#e4eef7" roughness={0.84} metalness={0.03} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0.25]}>
              <ringGeometry args={[5.08, 5.34, 72]} />
              <meshBasicMaterial color="#c2d6ea" transparent opacity={0.86} />
            </mesh>
            <mesh position={[0, 0.06, -1.2]}>
              <boxGeometry args={[18.5, 0.08, 5.4]} />
              <meshStandardMaterial color="#edf3f9" roughness={0.9} metalness={0.02} />
            </mesh>
            {office.workspaces.map((workspace) => {
              const station = stationMap[workspace.agent]
              const accent = accentFor(sceneMode, workspace.agent)
              return (
                <group key={`day-pad-${workspace.agent}`} position={[station.position[0], 0, station.position[2]]}>
                  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]}>
                    <circleGeometry args={[Math.max(station.ring - 0.16, 0.72), 48]} />
                    <meshStandardMaterial color="#f7fbff" roughness={0.76} metalness={0.02} />
                  </mesh>
                  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
                    <ringGeometry args={[station.ring, station.ring + 0.08, 48]} />
                    <meshBasicMaterial color={accent} transparent opacity={0.34} />
                  </mesh>
                </group>
              )
            })}
          </group>
        ) : null}

        <Grid
          position={[0, 0, 0.25]}
          args={[46, 32]}
          cellColor={sceneMode === 'night' ? '#183c98' : '#b8cee4'}
          sectionColor={sceneMode === 'night' ? '#0d214c' : '#e3edf7'}
          cellSize={1.05}
          sectionSize={5.25}
          fadeDistance={34}
          fadeStrength={sceneMode === 'night' ? 1.6 : 1.2}
          infiniteGrid={false}
        />

        <ConnectionTrails office={office} selectedAgent={workspaceOpen ? selectedWorkspace.agent : undefined} replayStep={replayStep} motionEnabled={isLive} sceneMode={sceneMode} />
        {office.workspaces.map((workspace) => (
          <AgentStation
            key={workspace.agent}
            workspace={workspace}
            selected={workspaceOpen && workspace.agent === selectedWorkspace.agent}
            active={isLive && workspace.agent === office.activeAgent}
            replayFocused={workspace.agent === focusedAgent}
            replayStep={replayStep}
            motionEnabled={isLive}
            sceneMode={sceneMode}
            onSelect={(agent) => {
              setSelectedAgent(agent)
              setWorkspaceOpen(true)
            }}
          />
        ))}
      </Canvas>

      {sceneMode === 'day' ? (
        <>
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.9),transparent_30%),linear-gradient(180deg,rgba(222,237,252,0.85),rgba(241,248,255,0.3)_36%,rgba(248,251,255,0.04)_70%)]" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[radial-gradient(circle_at_50%_0%,rgba(255,247,225,0.58),transparent_55%)]" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-[linear-gradient(180deg,rgba(219,232,246,0),rgba(209,227,245,0.52))]" />
        </>
      ) : (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-[radial-gradient(circle_at_top,rgba(138,215,204,0.14),transparent_58%)]" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-[linear-gradient(180deg,rgba(1,4,10,0),rgba(1,4,10,0.46))]" />
        </>
      )}
      <div className={`pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.3em] ${
        sceneMode === 'night'
          ? 'border border-white/8 bg-[rgba(7,12,18,0.46)] text-white/30'
          : 'border border-[#b8d3ea] bg-[rgba(248,252,255,0.72)] text-[#5d7791]'
      }`}>
        mouse = orbitar · wasd / flechas = navegar · enter = inspeccionar · t = tema
      </div>

      {workspaceOpen ? (
        <WorkspaceOverlay
          workspace={selectedWorkspace}
          replayStep={replayStep?.agent === selectedWorkspace.agent ? replayStep : undefined}
          onClose={() => setWorkspaceOpen(false)}
        />
      ) : null}
    </div>
  )
}
