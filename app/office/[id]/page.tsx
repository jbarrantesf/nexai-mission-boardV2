import { notFound } from 'next/navigation'
import { OfficeMissionRuntime } from '@/components/v2/OfficeMissionRuntime'
import { buildOfficeScene } from '@/lib/v2/office'
import { createWorkflowRepository } from '@/lib/v2/repository'

export const dynamic = 'force-dynamic'

export default async function OfficePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const repository = await createWorkflowRepository()
  const session = await repository.getSession(id)

  if (!session) {
    notFound()
  }

  const events = await repository.listEvents(id)
  const office = buildOfficeScene(session, events)

  return (
    <OfficeMissionRuntime
      initialOffice={office}
      initialSession={session}
      initialPreview={session.artifacts.preview}
    />
  )
}
