import {
  availableOre, buildingFor, constructionBlock, extractorAt, extractorCapacity, extractorCost,
  productionIntervalMs, recipeOre, refineryAt, refineryCost, refiningTimeMs,
  reinforcedAlloyCost, reinforcedOreCost, reinforcedOrePerCycle, headquartersBlock, requiresHeadquarters,
} from './colony.ts'
import type { Colony, ColonyAction, ColonyOutcome, TerrainLookup } from './colony.ts'
import { importColony, readColony, readLegacyColony, saveAction } from './colony-save.ts'
import type { ColonySnapshot, PlanetSummary } from './game-api.ts'
import { defaultSeed } from './terrain.ts'
import type { Axial } from './hex.ts'

const statusMessages: Record<Exclude<ColonyOutcome, 'built' | 'harvested' | 'refining' | 'collected' | 'founded'>, string> = {
  outside: 'Choisissez une case de la carte.',
  'headquarters-required': 'Placez d’abord la maison mère.',
  'headquarters-exists': 'La maison mère est déjà en place.',
  'headquarters-terrain': 'Choisissez des hexagones sur la terre ferme.',
  'headquarters-shape': 'Les trois hexagones doivent se toucher deux à deux et former un triangle.',
  terrain: 'Construisez un extracteur sur la roche ou une raffinerie en plaine.',
  occupied: 'Cette case possède déjà un bâtiment.',
  stock: 'Votre stock de minerai est insuffisant.',
  alloy: 'Votre stock d’alliage est insuffisant.',
  empty: 'Il n’y a pas encore de minerai à récolter.',
  'no-refinery': 'Cette case ne possède pas de raffinerie.',
  busy: 'Récupérez l’alliage du lot en cours avant de relancer la raffinerie.',
  waiting: 'Il n’y a pas encore d’alliage à récupérer.',
}

function setText(node: HTMLElement, value: string): void {
  if (node.textContent !== value) node.textContent = value
}

export function connectColonyPanel(
  panel: HTMLElement, planet: PlanetSummary, terrain: TerrainLookup,
  drawBuildings: (colony: Colony) => void, drawFoundation: (cells: readonly Axial[]) => void,
) {
  const ore = panel.querySelector<HTMLOutputElement>('#ore-stock')!
  const alloy = panel.querySelector<HTMLOutputElement>('#alloy-stock')!
  const detail = panel.querySelector<HTMLElement>('#colony-detail')!
  const button = panel.querySelector<HTMLButtonElement>('#colony-action')!
  const collect = panel.querySelector<HTMLButtonElement>('#collect-alloy')!
  const reinforcedOption = panel.querySelector<HTMLElement>('#reinforced-option')!
  const reinforcedDetail = panel.querySelector<HTMLElement>('#reinforced-detail')!
  const reinforcedButton = panel.querySelector<HTMLButtonElement>('#reinforced-action')!
  const importButton = panel.querySelector<HTMLButtonElement>('#import-colony')!
  const feedback = panel.querySelector<HTMLElement>('#colony-feedback')!
  const { id, seed } = planet
  const saveIndicator = document.getElementById('save-indicator')!
  const foundationPrompt = document.getElementById('foundation-prompt')!
  const quit = document.getElementById('quit-planet')!
  const format = new Intl.NumberFormat('fr-FR')
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(`jeu-sf-life-colony-${id}`) : undefined
  let colony: Colony | undefined
  let selected: Axial | undefined
  let foundation: Axial[] = []
  let primaryAction: ColonyAction['kind'] | undefined
  let pending = false
  let saveFailed = false
  let revision = -1
  let clockOffset = 0
  let legacy: unknown

  function setPrimary(label: string, kind?: ColonyAction['kind']): void {
    setText(button, label)
    primaryAction = kind
    button.disabled = pending || kind === undefined
  }

  function render(): void {
    if (!colony) return
    setText(saveIndicator, pending ? 'Enregistrement…' : saveFailed ? 'Sauvegarde à vérifier' : 'Enregistré')
    quit.setAttribute('aria-disabled', String(pending))
    importButton.hidden = !legacy || revision !== 0
    importButton.disabled = pending
    setText(ore, format.format(colony.ore))
    setText(alloy, format.format(colony.alloy))
    const now = performance.now() + clockOffset
    const refinery = selected && refineryAt(colony, selected)
    const extractor = selected && extractorAt(colony, selected)
    const building = selected && buildingFor(selected, terrain)
    collect.hidden = !refinery
    reinforcedOption.hidden = building !== 'extractor' || Boolean(extractor)

    const founding = requiresHeadquarters(colony)
    foundationPrompt.hidden = !founding
    if (founding) {
      reinforcedOption.hidden = true
      setText(detail, `Maison mère · ${foundation.length}/3. Choisissez trois cases de terre ferme qui forment un triangle. Sélectionnez de nouveau une case pour la retirer.`)
      setPrimary('Placer la maison mère', foundation.length === 3 ? 'found' : undefined)
      return
    }

    if (selected && colony.headquarters?.some(({ q, r }) => q === selected?.q && r === selected.r)) {
      reinforcedOption.hidden = true
      setText(detail, 'Maison mère · 3 hexagones.')
      setPrimary('Construire')
      return
    }

    if (!selected) {
      setText(detail, statusMessages.terrain)
      setPrimary('Construire')
      return
    }

    if (refinery) {
      const secondsLeft = refinery.readyAt === undefined
        ? undefined
        : Math.max(0, Math.ceil((refinery.readyAt - now) / 1000))
      const ready = secondsLeft === 0
      collect.disabled = pending || !ready
      setPrimary(`Raffiner · ${recipeOre} minerais`,
        secondsLeft === undefined && colony.ore >= recipeOre ? 'refine' : undefined)
      if (ready) {
        setText(detail, 'Raffinerie · 1 alliage à récupérer.')
      } else if (secondsLeft !== undefined) {
        setText(detail, `Raffinerie · Transformation en cours (${secondsLeft} s).`)
      } else {
        const recipe = `Raffinerie · ${recipeOre} minerais → 1 alliage en ${refiningTimeMs / 1000} s.`
        setText(detail, colony.ore < recipeOre ? `${recipe} ${statusMessages.stock}` : recipe)
      }
      return
    }

    if (extractor) {
      const amount = availableOre(extractor, now)
      const name = extractor.reinforced ? 'Extracteur renforcé' : 'Extracteur'
      setText(detail, `${name} · ${amount} / ${extractorCapacity} en réserve.`)
      setPrimary('Récolter le minerai', amount > 0 ? 'harvest' : undefined)
      return
    }

    const block = constructionBlock(colony, selected, undefined, terrain)
    setText(detail, block ? statusMessages[block]
      : building === 'refinery'
        ? `Raffinerie · ${recipeOre} minerais → 1 alliage en ${refiningTimeMs / 1000} s.`
        : `Extracteur · 1 minerai toutes les ${productionIntervalMs / 1000} s.`)
    const label = building === 'refinery' ? `Construire la raffinerie · ${refineryCost} minerais`
      : building === 'extractor' ? `Construire l’extracteur · ${extractorCost} minerais` : 'Construire'
    setPrimary(label, block ? undefined : 'build')

    if (building === 'extractor') {
      const reinforcedBlock = constructionBlock(colony, selected, 'reinforced-extractor', terrain)
      const cost = `${reinforcedOreCost} minerais + ${reinforcedAlloyCost} alliages`
      const production = `${reinforcedOrePerCycle} minerais toutes les ${productionIntervalMs / 1000} s`
      const explanation = reinforcedBlock ? ` ${statusMessages[reinforcedBlock]}` : ''
      setText(reinforcedDetail, `${cost} · ${production}.${explanation}`)
      reinforcedButton.disabled = pending || Boolean(reinforcedBlock)
    }
  }

  function show(snapshot: ColonySnapshot): void {
    if (snapshot.revision < revision) return
    clockOffset = snapshot.serverTime - performance.now()
    saveFailed = false
    if (!colony || snapshot.revision !== revision) {
      colony = snapshot.colony
      revision = snapshot.revision
      drawBuildings(colony)
      if (foundation.length && !requiresHeadquarters(colony)) {
        foundation = []
        drawFoundation(foundation)
      }
    }
    render()
  }

  async function refresh(): Promise<void> {
    try {
      show(await readColony(id))
    } catch (error) {
      console.error(error)
      saveFailed = true
      if (colony) {
        render()
        setText(feedback, 'Le serveur est indisponible. Réessayez dans un instant.')
        return
      }
      setText(saveIndicator, 'Sauvegarde indisponible')
      ore.textContent = '—'
      alloy.textContent = '—'
      setPrimary('Construire')
      collect.hidden = true
      reinforcedOption.hidden = true
      setText(detail, 'Sauvegarde SQLite indisponible. Rechargez la page pour réessayer.')
    }
  }

  async function run(kind: ColonyAction['kind']): Promise<void> {
    if (!colony || pending) return
    let action: ColonyAction
    if (kind === 'found') {
      const [a, b, c] = foundation
      if (!a || !b || !c) return
      action = { kind, cells: [a, b, c] }
    } else {
      if (!selected) return
      action = { kind, cell: selected }
    }
    pending = true
    render()
    try {
      const result = await saveAction(id, action)
      show(result)
      const { outcome, amount } = result
      if (outcome === 'founded') {
        feedback.textContent = 'Maison mère installée. Vous pouvez construire sur la planète.'
      } else if (outcome === 'built' && action.kind !== 'found') {
        const name = action.kind === 'build-reinforced' ? 'Extracteur renforcé construit'
          : buildingFor(action.cell, terrain) === 'refinery' ? 'Raffinerie construite' : 'Extracteur construit'
        feedback.textContent = `${name} sur la case (${action.cell.q}, ${action.cell.r}).`
      } else if (outcome === 'harvested') {
        feedback.textContent = amount === 1 ? '1 minerai ajouté au stock.' : `${amount} minerais ajoutés au stock.`
      } else if (outcome === 'refining') {
        feedback.textContent = 'Transformation lancée.'
      } else if (outcome === 'collected') {
        feedback.textContent = '1 alliage ajouté au stock.'
      } else if (outcome !== 'built') {
        feedback.textContent = statusMessages[outcome]
      }
      if (amount > 0 || outcome === 'founded') channel?.postMessage('updated')
    } catch (error) {
      console.error(error)
      saveFailed = true
      feedback.textContent = 'Échec de la sauvegarde. Réessayez.'
    } finally {
      pending = false
      render()
    }
  }

  button.addEventListener('click', () => {
    if (primaryAction) void run(primaryAction)
  })
  collect.addEventListener('click', () => { void run('collect') })
  reinforcedButton.addEventListener('click', () => { void run('build-reinforced') })
  importButton.addEventListener('click', async () => {
    if (!legacy || pending || revision !== 0) return
    pending = true
    render()
    try {
      show(await importColony(id, seed, legacy))
      setText(feedback, 'Sauvegarde du navigateur importée dans SQLite.')
      channel?.postMessage('updated')
    } catch (error) {
      await refresh()
      setText(feedback, error instanceof Error ? error.message : 'Impossible d’importer la sauvegarde.')
    } finally {
      pending = false
      render()
    }
  })
  channel?.addEventListener('message', () => { void refresh() })
  window.addEventListener('focus', () => { void refresh() })
  // Production is calculated from timestamps, so this timer only refreshes the display.
  window.setInterval(() => {
    if (colony && selected && (extractorAt(colony, selected) || refineryAt(colony, selected))) render()
  }, 250)

  quit.addEventListener('click', (event) => {
    if (pending) event.preventDefault()
  })
  void refresh()
  if (seed === defaultSeed) {
    void readLegacyColony(seed).then((saved) => {
      legacy = saved
      render()
    }).catch((error: unknown) => console.warn('Sauvegarde du navigateur indisponible.', error))
  }
  return (cell?: Axial) => {
    selected = cell
    feedback.textContent = ''
    if (cell && colony && requiresHeadquarters(colony) && !pending) {
      const existing = foundation.findIndex(({ q, r }) => q === cell.q && r === cell.r)
      if (existing >= 0) {
        foundation = foundation.filter((_, index) => index !== existing)
      } else {
        const next = [...foundation, cell]
        const block = headquartersBlock(colony, next, terrain)
        if (block) {
          setText(feedback, statusMessages[block])
          return
        }
        foundation = next
      }
      drawFoundation(foundation)
    }
    render()
  }
}
