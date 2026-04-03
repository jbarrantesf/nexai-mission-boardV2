import { MissionLaunchExperience } from '@/components/v2/MissionLaunchExperience'
import { buildIdleOfficeScene } from '@/lib/v2/office'
import { isPreviewHealthy } from '@/lib/v2/preview'
import { createWorkflowRepository } from '@/lib/v2/repository'

export const dynamic = 'force-dynamic'

export default async function Home() {
  const repository = await createWorkflowRepository()
  const sessions = await repository.listSessions()
  const idleOffice = buildIdleOfficeScene()
  const sessionEvents = await Promise.all(
    sessions.map(async (session) => [session.id, await repository.listEvents(session.id)] as const)
  )
  const sessionEventsById = Object.fromEntries(sessionEvents)
  const previewHealthEntries = await Promise.all(
    sessions.map(async (session) => [session.id, await isPreviewHealthy(session.artifacts.preview)] as const)
  )
  const previewHealthBySessionId = Object.fromEntries(previewHealthEntries)

  return (
    <MissionLaunchExperience
      idleOffice={idleOffice}
      sessions={sessions}
      sessionEventsById={sessionEventsById}
      previewHealthBySessionId={previewHealthBySessionId}
    />
  )
}
