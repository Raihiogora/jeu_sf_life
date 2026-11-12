import { Application, Container, Graphics } from 'pixi.js'
import { axialToPixel, hexCorners, pixelToAxial } from './hex.ts'
import type { Axial, Point } from './hex.ts'
import { terrainTypes } from './terrain.ts'
import { cellKey } from './game-api.ts'
import { loadSurface } from './colony-save.ts'
import { startPlanetMenu } from './planet-menu.ts'
import { connectColonyPanel } from './colony-panel.ts'
import './style.css'

const cellSize = 20
const minZoom = 0.35
const maxZoom = 3
const zoomStep = 1.25
const numberFormat = new Intl.NumberFormat('fr-FR')

function element<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Élément manquant : ${id}`)
  return node as T
}

const map = element('map')
const message = element('map-message')
const zoomLevel = element('zoom-level')
const zoomIn = element<HTMLButtonElement>('zoom-in')
const zoomOut = element<HTMLButtonElement>('zoom-out')
const reset = element<HTMLButtonElement>('reset')
const terrainName = element('terrain-name')
const coordQ = element('coord-q')
const coordR = element('coord-r')
const legend = element('legend')

for (const { label, color } of Object.values(terrainTypes)) {
  const item = document.createElement('li')
  const swatch = document.createElement('span')
  swatch.className = 'swatch'
  swatch.style.background = `#${color.toString(16).padStart(6, '0')}`
  item.append(swatch, label)
  legend.append(item)
}

async function startMap(id: number): Promise<void> {
  const surface = await loadSurface(id).catch((error: unknown) => {
    console.error(error)
    message.textContent = 'Carte indisponible. Vérifiez que le serveur du jeu est démarré ou revenez au menu.'
  })
  if (!surface) return

  const { seed, radius, cells, name } = surface
  element('planet-heading').textContent = name
  document.title = `${name} · Jeu SF Life`
  const terrainByCell = new Map(cells.map((cell) => [cellKey(cell), cell.kind]))
  const lookupTerrain = (cell: Axial) => terrainByCell.get(cellKey(cell))
  element('cell-count').textContent = `${numberFormat.format(cells.length)} hexagones`
  element('seed').textContent = String(seed)

  const app = new Application()
  await app.init({
    width: map.clientWidth,
    height: map.clientHeight,
    preference: 'webgl',
    antialias: true,
    autoDensity: true,
    autoStart: false,
    resolution: Math.min(window.devicePixelRatio, 2),
    background: 0x0c141e,
  })

  const world = new Container()
  const terrain = new Graphics()
  const selection = new Graphics()
  const foundation = new Graphics()
  const buildings = new Graphics()
  const reticle = new Graphics()
  app.stage.eventMode = 'none'
  world.addChild(terrain, foundation, selection, buildings)
  app.stage.addChild(world, reticle)
  map.append(app.canvas)
  app.canvas.setAttribute('aria-hidden', 'true')

  for (const cell of cells) {
    const center = axialToPixel(cell, cellSize)
    const { kind, detail } = cell
    terrain.poly(hexCorners(center, cellSize - 0.85))
      .fill(terrainTypes[kind].color)
      .stroke({ color: 0xd3eff0, alpha: 0.07, width: 0.8 })
    terrain.poly(hexCorners(center, cellSize - 0.85))
      .fill({ color: 0x06111b, alpha: detail * 0.17 })
    if (detail > 0.87) {
      terrain.circle(center.x, center.y, 1.45).fill({ color: 0xe3f1ec, alpha: 0.32 })
    }
  }

  let zoom = 1
  let camera: Point = { x: 0, y: 0 }
  let drag: { id: number; start: Point; camera: Point; moved: boolean } | undefined

  function center(): Point {
    return { x: app.screen.width / 2, y: app.screen.height / 2 }
  }

  function render(): void {
    const { x, y } = center()
    const xLimit = radius * Math.sqrt(3) * cellSize
    const yLimit = radius * 1.5 * cellSize
    camera.x = Math.max(-xLimit, Math.min(xLimit, camera.x))
    camera.y = Math.max(-yLimit, Math.min(yLimit, camera.y))
    world.position.set(x - camera.x * zoom, y - camera.y * zoom)
    world.scale.set(zoom)
    reticle.clear()
    if (map.matches(':focus-visible')) {
      reticle.circle(x, y, 5).stroke({ color: 0xe6eef1, width: 1.5 })
    }
    zoomLevel.textContent = `${numberFormat.format(Math.round(zoom * 100))} %`
    zoomIn.disabled = zoom >= maxZoom
    zoomOut.disabled = zoom <= minZoom
    app.render()
  }

  function toWorld(point: Point): Point {
    return {
      x: (point.x - world.x) / zoom,
      y: (point.y - world.y) / zoom,
    }
  }

  function zoomAt(factor: number, anchor: Point): void {
    const target = toWorld(anchor)
    const midpoint = center()
    zoom = Math.max(minZoom, Math.min(maxZoom, zoom * factor))
    camera = {
      x: target.x - (anchor.x - midpoint.x) / zoom,
      y: target.y - (anchor.y - midpoint.y) / zoom,
    }
    render()
  }

  const selectColonyCell = connectColonyPanel(element('colony-panel'), surface, lookupTerrain, ({ extractors, refineries, headquarters }) => {
    buildings.clear()
    for (const cell of headquarters ?? []) {
      buildings.poly(hexCorners(axialToPixel(cell, cellSize), cellSize - 1.1))
        .fill({ color: 0x9ce3ce, alpha: 0.34 })
        .stroke({ color: 0xb6ffe5, width: 2 })
    }
    if (headquarters) {
      const { x, y } = axialToPixel(headquarters[0], cellSize)
      buildings.roundRect(x - 7, y - 7, 14, 14, 2)
        .fill(0xb6ffe5).stroke({ color: 0x10251f, width: 2 })
      buildings.moveTo(x - 3, y - 4).lineTo(x - 3, y + 4)
        .moveTo(x + 3, y - 4).lineTo(x + 3, y + 4)
        .moveTo(x - 3, y).lineTo(x + 3, y)
        .stroke({ color: 0x10251f, width: 1.5 })
    }
    for (const { cell, reinforced } of extractors) {
      const { x, y } = axialToPixel(cell, cellSize)
      buildings.poly([x, y - 8, x + 8, y, x, y + 8, x - 8, y])
        .fill(reinforced ? 0xe2c8f5 : 0xfbd78a)
        .stroke({ color: 0x131c26, width: 2 })
      if (reinforced) {
        buildings.moveTo(x - 3, y + 1).lineTo(x, y - 2).lineTo(x + 3, y + 1)
          .stroke({ color: 0x131c26, width: 2 })
      } else {
        buildings.circle(x, y, 2).fill(0x131c26)
      }
    }
    for (const { cell } of refineries) {
      const { x, y } = axialToPixel(cell, cellSize)
      buildings.roundRect(x - 7, y - 7, 14, 14, 2)
        .fill(0x9ad9ee)
        .stroke({ color: 0x131c26, width: 2 })
      buildings.moveTo(x - 4, y + 3).lineTo(x + 4, y + 3)
        .moveTo(x - 4, y - 2).lineTo(x + 4, y - 2)
        .stroke({ color: 0x131c26, width: 1.5 })
    }
    render()
  }, (cells) => {
    foundation.clear()
    for (const cell of cells) {
      foundation.poly(hexCorners(axialToPixel(cell, cellSize), cellSize - 2.5))
        .fill({ color: 0x9ce3ce, alpha: 0.24 })
        .stroke({ color: 0x9ce3ce, width: 3 })
    }
    render()
  })

  function select(cell: Axial): void {
    selection.clear()
    const kind = lookupTerrain(cell)
    if (!kind) {
      terrainName.textContent = 'Aucune case'
      coordQ.textContent = '—'
      coordR.textContent = '—'
      selectColonyCell()
    } else {
      const position = axialToPixel(cell, cellSize)
      selection.poly(hexCorners(position, cellSize - 1.4))
        .fill({ color: 0xc6fff0, alpha: 0.22 })
        .stroke({ color: 0x07141c, width: 4 })
      selection.poly(hexCorners(position, cellSize - 1.4))
        .stroke({ color: 0xc6fff0, width: 2 })
      terrainName.textContent = terrainTypes[kind].label
      coordQ.textContent = String(cell.q)
      coordR.textContent = String(cell.r)
      selectColonyCell(cell)
    }
    render()
  }

  function eventPoint(event: MouseEvent): Point {
    const bounds = map.getBoundingClientRect()
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
  }

  function endDrag(event: PointerEvent): void {
    if (drag?.id !== event.pointerId) return
    drag = undefined
    map.classList.remove('dragging')
  }

  map.addEventListener('pointerdown', (event) => {
    if (drag || event.button !== 0) return
    drag = { id: event.pointerId, start: eventPoint(event), camera: { ...camera }, moved: false }
    map.setPointerCapture(event.pointerId)
    map.focus({ preventScroll: true })
  })
  map.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return
    const point = eventPoint(event)
    const dx = point.x - drag.start.x
    const dy = point.y - drag.start.y
    if (!drag.moved && Math.hypot(dx, dy) < 5) return
    drag.moved = true
    map.classList.add('dragging')
    camera = { x: drag.camera.x - dx / zoom, y: drag.camera.y - dy / zoom }
    render()
  })
  map.addEventListener('pointerup', (event) => {
    if (drag?.id !== event.pointerId) return
    if (!drag.moved) select(pixelToAxial(toWorld(eventPoint(event)), cellSize))
    endDrag(event)
  })
  map.addEventListener('pointercancel', endDrag)
  map.addEventListener('lostpointercapture', endDrag)
  map.addEventListener('wheel', (event) => {
    event.preventDefault()
    if (event.deltaY === 0) return
    const multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? app.screen.height : 1
    const delta = Math.max(-150, Math.min(150, event.deltaY * multiplier))
    zoomAt(Math.exp(-delta * 0.002), eventPoint(event))
  }, { passive: false })

  const directions = new Map<string, Point>([
    ['ArrowLeft', { x: -1, y: 0 }],
    ['ArrowRight', { x: 1, y: 0 }],
    ['ArrowUp', { x: 0, y: -1 }],
    ['ArrowDown', { x: 0, y: 1 }],
  ])
  map.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      select(pixelToAxial(camera, cellSize))
      return
    }
    const direction = directions.get(event.key)
    if (!direction) return
    event.preventDefault()
    camera.x += direction.x * 42 / zoom
    camera.y += direction.y * 42 / zoom
    render()
  })
  map.addEventListener('focus', render)
  map.addEventListener('blur', render)

  zoomIn.addEventListener('click', () => zoomAt(zoomStep, center()))
  zoomOut.addEventListener('click', () => zoomAt(1 / zoomStep, center()))
  reset.addEventListener('click', () => {
    camera = { x: 0, y: 0 }
    zoom = 1
    render()
  })

  new ResizeObserver(() => {
    if (!map.clientWidth || !map.clientHeight) return
    app.renderer.resize(map.clientWidth, map.clientHeight)
    render()
  }).observe(map)

  render()
  message.hidden = true
  reset.disabled = false
}

const requestedPlanet = new URLSearchParams(window.location.search).get('planet')
const planetId = Number(requestedPlanet)
if (Number.isSafeInteger(planetId) && planetId > 0) {
  element('planet-game').hidden = false
  void startMap(planetId).catch((error: unknown) => {
    console.error(error)
    message.textContent = 'Impossible d’afficher la carte. Vérifiez que WebGL est disponible dans votre navigateur.'
  })
} else {
  const menu = element('planet-menu')
  menu.hidden = false
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) window.location.reload()
  })
  void startPlanetMenu(menu)
}
