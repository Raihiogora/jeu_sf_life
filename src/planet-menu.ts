import { createPlanet, listPlanets, readLegacyColony } from './colony-save.ts'
import { defaultSeed } from './terrain.ts'

export function planetHref(id: number): string {
  return `/?planet=${id}`
}

export async function startPlanetMenu(menu: HTMLElement): Promise<void> {
  const form = menu.querySelector<HTMLFormElement>('form')!
  const name = menu.querySelector<HTMLInputElement>('#planet-name')!
  const create = menu.querySelector<HTMLButtonElement>('#create-planet')!
  const restore = menu.querySelector<HTMLButtonElement>('#restore-legacy')!
  const list = menu.querySelector<HTMLUListElement>('#planet-list')!
  const empty = menu.querySelector<HTMLElement>('#planet-empty')!
  const feedback = menu.querySelector<HTMLElement>('#planet-feedback')!
  const format = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
  let legacy: unknown
  let pending = false

  async function add(planetName: string, saved?: unknown): Promise<void> {
    if (pending) return
    pending = true
    create.disabled = true
    restore.disabled = true
    feedback.textContent = saved ? 'Import de la sauvegarde…' : 'Création de la planète…'
    try {
      const planet = await createPlanet(planetName, saved ? { seed: defaultSeed, colony: saved } : undefined)
      window.location.assign(planetHref(planet.id))
    } catch (error) {
      feedback.textContent = error instanceof Error ? error.message : 'La création a échoué.'
      pending = false
      create.disabled = false
      restore.disabled = false
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    void add(name.value)
  })
  restore.addEventListener('click', () => { if (legacy) void add('Planète d’origine', legacy) })

  try {
    const planets = await listPlanets()
    empty.textContent = 'Aucune planète enregistrée.'
    empty.hidden = planets.length > 0
    for (const planet of planets) {
      const link = document.createElement('a')
      link.href = planetHref(planet.id)
      link.className = 'planet-link'
      const label = document.createElement('strong')
      label.textContent = planet.name
      const time = document.createElement('time')
      const saved = new Date(planet.savedAt)
      time.dateTime = saved.toISOString()
      time.textContent = `Enregistrée le ${format.format(saved)}`
      link.append(label, time)
      const item = document.createElement('li')
      item.append(link)
      list.append(item)
    }

    if (!planets.some((planet) => planet.seed === defaultSeed)) {
      legacy = await readLegacyColony(defaultSeed).catch(() => undefined)
      restore.hidden = !legacy
    }
  } catch (error) {
    empty.textContent = 'Impossible de charger les planètes. Vérifiez que le serveur est démarré.'
    console.error(error)
  }
}
