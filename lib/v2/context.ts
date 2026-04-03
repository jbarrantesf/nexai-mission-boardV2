import { buildPromptReadyScaffold, buildScaffoldManifest } from '@/lib/v2/artifacts'
import type { ArtifactBundle, WorkflowV2ProjectBrief } from '@/lib/v2/types'

interface BuildStructuredContextInput {
  brief: WorkflowV2ProjectBrief
  artifacts?: ArtifactBundle
  instructions?: string[]
}

function renderSection(title: string, lines: string[]): string {
  const content = lines.filter(Boolean).join('\n')
  return content ? `## ${title}\n${content}` : ''
}

export function buildStructuredContext({
  brief,
  artifacts,
  instructions = [],
}: BuildStructuredContextInput): string {
  const sections: string[] = []

  sections.push(
    renderSection('Proyecto', [
      `Nombre: ${brief.projectName}`,
      `Descripcion: ${brief.description}`,
      '',
      'Objetivos:',
      ...brief.objectives.map((objective, index) => `${index + 1}. ${objective}`),
      ...(brief.constraints?.length
        ? ['', 'Restricciones:', ...brief.constraints.map((constraint) => `- ${constraint}`)]
        : []),
      brief.clientName ? `Cliente: ${brief.clientName}` : '',
      brief.additionalContext ? `Contexto adicional: ${brief.additionalContext}` : '',
    ])
  )

  if (artifacts?.strategy) {
    sections.push(renderSection('Plan Estrategico', [artifacts.strategy]))
  }

  if (artifacts?.architecture) {
    sections.push(renderSection('Arquitectura', [artifacts.architecture]))
  }

  if (artifacts?.contracts?.length) {
    sections.push(
      renderSection(
        'Contratos API',
        artifacts.contracts.map((contract) =>
          [
            `- ${contract.method} ${contract.path} (${contract.auth})`,
            contract.requestShape ? `  Request: ${contract.requestShape}` : '',
            contract.responseShape ? `  Response: ${contract.responseShape}` : '',
            contract.notes ? `  Notas: ${contract.notes}` : '',
          ]
            .filter(Boolean)
            .join('\n')
        )
      )
    )
  }

  if (artifacts?.scaffold?.length) {
    sections.push(
      renderSection('Scaffold Compartido', [
        'Manifest:',
        ...buildScaffoldManifest(artifacts.scaffold).map((path) => `- ${path}`),
        '',
        'Snapshot:',
        '```json',
        buildPromptReadyScaffold(artifacts.scaffold),
        '```',
      ])
    )
  }

  if (artifacts?.security) {
    sections.push(renderSection('Seguridad', [artifacts.security]))
  }

  if (artifacts?.reviewNotes) {
    sections.push(renderSection('Review Notes', [artifacts.reviewNotes]))
  }

  if (instructions.length > 0) {
    sections.push(
      renderSection('Instrucciones Operativas', instructions.map((instruction) => `- ${instruction}`))
    )
  }

  return sections.filter(Boolean).join('\n\n')
}
