import {
  availableOre, constructionBlock, extractorAt, extractorCapacity, extractorCost, productionIntervalMs,
} from './colony.ts'
import type { Colony, ColonyAction, ColonyOutcome, Extractor } from './colony.ts'
import { openColonySave, readColony, saveAction } from './colony-save.ts'
import type { Axial } from './hex.ts'

const statusMessages: Record<Exclude<ColonyOutcome, 'built' | 'harvested'>, string> = {
  outside: 'Choisissez une case de la carte.',
  terrain: 'Les extracteurs se construisent sur la roche.',
  occupied: 'Cette case possède déjà un extracteur.',
  stock: 'Votre stock de minerai est insuffisant.',
  empty: 'Il n’y a pas encore de minerai à récolter.',
}

export function connectColonyPanel(panel: HTMLElement, drawExtractors: (extractors: Extractor[]) => void) {
  const stock = panel.querySelector<HTMLOutputElement>('#ore-stock')!
  const detail = panel.querySelector<HTMLElement>('#colony-detail')!
  const button = panel.querySelector<HTMLButtonElement>('#colony-action')!
  const feedback = panel.querySelector<HTMLElement>('#colony-feedback')!
  const costLabel = `Construire · ${extractorCost} minerai`
  const format = new Intl.NumberFormat('fr-FR')
  const database = openColonySave()
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('jeu-sf-life-colony') : undefined
  let colony: Colony | undefined
  let selected: Axial | undefined
  let pending = false

  function setText(node: HTMLElement, value: string): void {
    if (node.textContent !== value) node.textContent = value
  }

  function render(): void {
    if (!colony) return

    setText(stock, format.format(colony.ore))
    if (!selected) {
      setText(detail, 'Sélectionnez une case de roche pour construire un extracteur.')
      setText(button, costLabel)
      button.disabled = true
      return
    }

    const extractor = extractorAt(colony, selected)
    if (extractor) {
      const amount = availableOre(extractor, Date.now())
      setText(detail, `Extracteur · ${amount} / ${extractorCapacity} en réserve.`)
      setText(button, 'Récolter le minerai')
      button.disabled = pending || amount === 0
      return
    }

    const block = constructionBlock(colony, selected)
    setText(detail, block
      ? statusMessages[block]
      : `Extracteur · 1 minerai toutes les ${productionIntervalMs / 1000} s.`)
    setText(button, costLabel)
    button.disabled = pending || Boolean(block)
  }

  function show(next: Colony): void {
    colony = next
    drawExtractors(next.extractors)
    render()
  }

  async function refresh(): Promise<void> {
    try {
      show(await readColony(await database))
    } catch (error) {
      console.error(error)
      colony = undefined
      stock.textContent = '—'
      button.disabled = true
      setText(detail, 'Sauvegarde locale indisponible. Rechargez la page pour réessayer.')
    }
  }

  button.addEventListener('click', async () => {
    if (!colony || !selected || pending) return
    const kind = extractorAt(colony, selected) ? 'harvest' : 'build'
    const action: ColonyAction = { kind, cell: selected }
    pending = true
    render()
    try {
      const result = await saveAction(await database, action)
      show(result.colony)
      if (result.outcome === 'built') {
        feedback.textContent = `Extracteur construit sur la case (${action.cell.q}, ${action.cell.r}).`
      } else if (result.outcome === 'harvested') {
        feedback.textContent = result.amount === 1
          ? '1 minerai ajouté au stock.'
          : `${result.amount} minerais ajoutés au stock.`
      } else {
        feedback.textContent = statusMessages[result.outcome]
      }
      if (result.amount > 0) channel?.postMessage('updated')
    } catch (error) {
      console.error(error)
      feedback.textContent = 'Échec de la sauvegarde. Réessayez.'
    } finally {
      pending = false
      render()
    }
  })

  channel?.addEventListener('message', () => { void refresh() })
  window.addEventListener('focus', () => { void refresh() })
  // Production is calculated from timestamps, so this timer only refreshes the display.
  window.setInterval(() => {
    if (colony && selected && extractorAt(colony, selected)) render()
  }, 250)

  void refresh()
  return (cell?: Axial) => {
    selected = cell
    feedback.textContent = ''
    render()
  }
}
