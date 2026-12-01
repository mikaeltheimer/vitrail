// lib/affichages/galaxie.ts
// Affichage « galaxie » : chaque don est une étoile sur l'un des deux bras d'une spirale. Le centre, ce sont les premiers
// donateurs ; chaque nouveau don arrive au bout d'un bras (ordre d'arrivée, `Piece.arrival`). Aucun lien entre les
// étoiles : rien ne doit laisser croire que deux donateurs sont reliés (décision de Mika, 1er déc. 2026).
//
// Stabilité : la place d'une étoile ne dépend que de son rang d'arrivée et de son identifiant, jamais du nombre total de
// dons. Un nouveau don ne déplace personne ; seule l'échelle de l'ensemble se resserre un peu quand la galaxie grandit.
//
// Chaque `Tile` est la zone de clic de l'étoile (un cercle, la moitié de la distance à la voisine la plus proche : elles ne
// se chevauchent jamais). `area` porte la taille de l'étoile (selon le montant, comme les pièces du vitrail).
//
// Étiquettes (piste B) : rien de loin. En s'approchant, les noms des étoiles près du centre de l'écran s'allument ;
// plus près encore, un médaillon avec la photo apparaît au-dessus de l'étoile, puis le témoignage.

import { UNIVERSE_RADIUS, mulberry32, type Point, type Tile, type TileData, type TilingItem } from '../tiling'
import type { GlassColors } from '../glass'

/** Pas de la spirale (unités arbitraires ; la galaxie est remise à l'échelle du disque ensuite). */
const C = 10
/**
 * Enroulement : angle = TWIST × ln(1 + √rang / 4). Il croît lentement : environ 3/4 de tour pour 200 dons, 1 pour 800.
 * Plus enroulée, vue de 3/4, elle se lit comme un anneau. Bras larges (ARM_WIDTH) : moins de vide entre eux.
 */
const TWIST = 3.1
const ARM_WIDTH = 2.7
/** Part des étoiles posées hors des bras, dans le disque (le « corps » de la galaxie). */
const HALO = 0.2
/**
 * Vue de 3/4 : le disque de la galaxie est incliné (hauteur × TILT). Les étoiles du bas (plus proches) sont un peu plus
 * grandes que celles du haut (plus loin) : DEPTH = écart de taille entre l'avant et l'arrière.
 */
export const TILT = 0.52
const DEPTH = 0.24
const SIDES = 32

function hashId(id: string): number {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function circlePoly(cx: number, cy: number, r: number): Point[] {
  const p: Point[] = []
  for (let i = 0; i < SIDES; i++) {
    const a = (i / SIDES) * Math.PI * 2
    p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
  }
  return p
}

/**
 * Disposition de la galaxie. `items` doit être dans l'ordre d'arrivée (le premier donateur d'abord) : voir tilePieces.
 * Mêmes sorties que computeTileData (lib/tiling.ts).
 */
export function computeGalaxyData(items: TilingItem[]): TileData[] {
  const n = items.length
  if (n === 0) return []
  // Orientation fixe : elle ne doit pas changer d'un don à l'autre (pas de graine liée à l'ensemble des dons)
  const turn = 0.6
  const x = new Float64Array(n)
  const y = new Float64Array(n)
  items.forEach((it, i) => {
    const rand = mulberry32(hashId(it.id))
    const s = Math.sqrt(i + 0.5)
    let rr = C * s
    let th: number
    if (rand() < HALO && i > 6) {
      // Dans le disque, entre les bras
      th = rand() * Math.PI * 2
      rr *= 0.85 + rand() * 0.3
    } else {
      const arm = i % 2
      th = turn + arm * Math.PI + TWIST * Math.log(1 + s / 4)
      // Bras épais : écart d'angle plus fort près du centre, écart radial modéré
      th += (rand() - 0.5) * 0.7 / (1 + s * 0.18)
      rr += (rand() - 0.5) * C * ARM_WIDTH
    }
    rr = Math.max(C * 0.4, rr)
    x[i] = Math.cos(th) * rr
    y[i] = Math.sin(th) * rr
  })
  // Profondeur (avant de l'incliner) : -1 au fond (haut), +1 devant (bas)
  let maxY = 1e-9
  for (let i = 0; i < n; i++) maxY = Math.max(maxY, Math.abs(y[i]))
  const depth = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    depth[i] = y[i] / maxY
    y[i] *= TILT
  }

  // Espacement minimal entre voisines (quelques passes locales) : sinon deux étoiles presque confondues auraient une zone
  // de clic minuscule. Chaque étoile ne bouge qu'à cause de ses voisines : un nouveau don au bout d'un bras ne touche pas
  // le reste de la galaxie.
  const cell = C * 1.5
  const key = (gx: number, gy: number) => (gx + 4096) * 8192 + (gy + 4096)
  const buildGrid = () => {
    const gr = new Map<number, number[]>()
    for (let i = 0; i < n; i++) {
      const k = key(Math.floor(x[i] / cell), Math.floor(y[i] / cell))
      const l = gr.get(k)
      if (l) l.push(i)
      else gr.set(k, [i])
    }
    return gr
  }
  const MIN = C * 0.55
  for (let pass = 0; pass < 24; pass++) {
    const gr = buildGrid()
    let moved = 0
    for (let i = 0; i < n; i++) {
      const gx = Math.floor(x[i] / cell)
      const gy = Math.floor(y[i] / cell)
      for (let ox = -1; ox <= 1; ox++)
        for (let oy = -1; oy <= 1; oy++) {
          const l = gr.get(key(gx + ox, gy + oy))
          if (!l) continue
          for (const j of l) {
            if (j <= i) continue
            const dx = x[j] - x[i]
            const dy = y[j] - y[i]
            const d = Math.hypot(dx, dy)
            if (d >= MIN || d < 1e-9) continue
            const push = ((MIN - d) / d) * 0.5
            x[i] -= dx * push
            y[i] -= dy * push
            x[j] += dx * push
            y[j] += dy * push
            moved++
          }
        }
    }
    if (moved === 0) break
  }

  // Distance à la voisine la plus proche, pour la zone de clic
  const grid = buildGrid()
  const nn = new Float64Array(n).fill(C * 3)
  for (let i = 0; i < n; i++) {
    const gx = Math.floor(x[i] / cell)
    const gy = Math.floor(y[i] / cell)
    for (let ox = -2; ox <= 2; ox++)
      for (let oy = -2; oy <= 2; oy++) {
        const l = grid.get(key(gx + ox, gy + oy))
        if (!l) continue
        for (const j of l) if (j !== i) nn[i] = Math.min(nn[i], Math.hypot(x[j] - x[i], y[j] - y[i]))
      }
  }

  let ext = 0
  for (let i = 0; i < n; i++) ext = Math.max(ext, Math.hypot(x[i], y[i]) + nn[i] / 2)
  const sc = ext > 0 ? (UNIVERSE_RADIUS * 0.97) / ext : 1
  const meanW = items.reduce((a, it) => a + Math.max(it.weight, 0), 0) / n || 1

  return items.map((it, i) => {
    const cx = x[i] * sc
    const cy = y[i] * sc
    const hit = Math.max(nn[i] * 0.5 * sc, 0.5)
    // Taille de l'étoile : ∝ √(poids / moyenne), bornée
    const star = C * sc * 0.16 * Math.min(2.4, Math.max(0.55, Math.sqrt(Math.max(it.weight, 0) / meanW))) * (1 + DEPTH * 0.5 * depth[i])
    return {
      id: it.id,
      poly: circlePoly(cx, cy, hit),
      bbox: [cx - hit, cy - hit, cx + hit, cy + hit] as [number, number, number, number],
      centroid: [cx, cy] as Point,
      area: Math.PI * star * star,
      // Le focus (clic) cadre cette taille : un peu plus que la zone de clic, pour garder des voisines à l'écran
      equivRadius: Math.max(hit, C * sc * 0.5) * 2.2,
      labelCenter: [cx, cy] as Point,
      inRadius: hit,
    }
  })
}

// ---------- Rendu ----------

export interface GalaxyPiece {
  name: string | null
  message: string | null
  photoUrl: string | null
}

export interface GalaxyScene {
  tiles: Map<string, Tile>
  pieces: Map<string, GalaxyPiece>
  colorsOf: (id: string) => GlassColors
  imageOf: (url: string) => CanvasImageSource | null | undefined
  view: { scale: number; ox: number; oy: number }
  width: number
  height: number
  uiScale: number
  focusId: string | null
  stageId: string | null
  anon: string
  quotes: readonly [string, string]
  fontDisplay: string
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/**
 * Taille d'une étoile à l'écran (rayon du cœur, en px). De loin, un point de lumière (elle grossit moins vite que le
 * zoom) ; de près, elle grandit avec le reste, pour ne pas devenir un simple point au milieu du vide.
 */
export function starSizePx(t: Tile, scale: number, u = 1): number {
  const raw = Math.sqrt(t.area / Math.PI) * scale
  return clamp(Math.max(Math.sqrt(raw) * 1.15, raw * 0.45), 0.9, 22) * u
}

/**
 * Une étoile : halo de sa couleur, cœur blanc ; de près, quatre aigrettes fines (comme sur une photo d'étoile).
 * `sparkle` (0 à 1) : éclat de l'étoile choisie (cœur plus grand, aigrettes plus longues) ; `phase` les fait tourner
 * et respirer quand la page anime le scintillement.
 */
export function paintStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: [number, number, number], dim: number, sparkle: number, phase: number, u = 1) {
  const c = rgb.map(Math.round)
  const k = 1 + sparkle * (0.35 + 0.2 * Math.sin(phase * 2.1))
  const R = r * k
  const glowMul = 4.5 - 1.5 * smooth(r, 6 * u, 18 * u)
  const halo = ctx.createRadialGradient(x, y, 0, x, y, R * glowMul)
  halo.addColorStop(0, `rgba(${Math.min(255, c[0] + 90)},${Math.min(255, c[1] + 90)},${Math.min(255, c[2] + 90)},${0.85 * dim})`)
  halo.addColorStop(0.28, `rgba(${c[0]},${c[1]},${c[2]},${(0.42 + 0.2 * sparkle) * dim})`)
  halo.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`)
  ctx.fillStyle = halo
  ctx.beginPath()
  ctx.arc(x, y, R * glowMul, 0, Math.PI * 2)
  ctx.fill()
  // Aigrettes : visibles de près, ou sur l'étoile choisie
  const spikes = Math.max(smooth(r, 5 * u, 12 * u) * 0.5, sparkle)
  if (spikes > 0.02) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(Math.PI / 4 + phase * 0.25)
    ctx.globalCompositeOperation = 'lighter'
    const len = Math.min(R * (2.8 + 2.2 * sparkle), 64 * u)
    for (let a = 0; a < 4; a++) {
      const gr = ctx.createLinearGradient(0, 0, len, 0)
      gr.addColorStop(0, `rgba(255,250,240,${0.55 * spikes * dim})`)
      gr.addColorStop(1, 'rgba(255,250,240,0)')
      ctx.fillStyle = gr
      ctx.beginPath()
      ctx.moveTo(0, -R * 0.12)
      ctx.lineTo(len, 0)
      ctx.lineTo(0, R * 0.12)
      ctx.closePath()
      ctx.fill()
      ctx.rotate(Math.PI / 2)
    }
    ctx.restore()
  }
  // Cœur : plus petit, en proportion, sur une grande étoile (sinon c'est un disque blanc, pas une étoile)
  const coreR = R * (0.62 - 0.3 * smooth(r, 6 * u, 20 * u))
  const core = ctx.createRadialGradient(x, y, 0, x, y, coreR)
  core.addColorStop(0, `rgba(255,253,246,${dim})`)
  core.addColorStop(0.6, `rgba(255,250,238,${0.9 * dim})`)
  core.addColorStop(1, `rgba(${Math.min(255, c[0] + 120)},${Math.min(255, c[1] + 120)},${Math.min(255, c[2] + 120)},0)`)
  ctx.fillStyle = core
  ctx.beginPath()
  ctx.arc(x, y, coreR, 0, Math.PI * 2)
  ctx.fill()
}

/**
 * Mise en valeur animée (pages /vitrail et /ecran) : l'étoile choisie scintille, l'étoile survolée s'éclaire un peu.
 * Aucun anneau : rien ne passe sur le nom ni sur la photo. Coordonnées écran (transformation : seulement le dpr).
 */
export function drawGalaxyHighlight(ctx: CanvasRenderingContext2D, t: Tile, rgb: [number, number, number], view: { scale: number; ox: number; oy: number }, now: number, strong: boolean, reduced: boolean) {
  const x = t.labelCenter[0] * view.scale + view.ox
  const y = t.labelCenter[1] * view.scale + view.oy
  const r = starSizePx(t, view.scale)
  ctx.save()
  paintStar(ctx, x, y, r, rgb, 1, strong ? (reduced ? 0.8 : 0.75 + 0.25 * Math.sin(now / 260)) : 0.35, reduced ? 0 : now / 900, 1)
  ctx.restore()
}
const smooth = (v: number, a: number, b: number) => clamp((v - a) / (b - a), 0, 1)

/** Seuils (taille de la zone de clic à l'écran, en px) : nom, médaillon, témoignage. */
const NAME_FROM = 15
const NAME_FULL = 24
const MEDAL_FROM = 34
const MEDAL_FULL = 48
const MESSAGE_FROM = 62

/**
 * Dessine la galaxie en coordonnées écran (transformation : seulement le dpr). Étoiles, puis étiquettes placées sans
 * se chevaucher, en commençant par les étoiles les plus proches du centre de l'écran.
 */
export function drawGalaxy(ctx: CanvasRenderingContext2D, g: GalaxyScene) {
  const { view, width: W, height: H } = g
  const u = g.uiScale
  const midX = W / 2
  const midY = H / 2
  const diag = Math.hypot(midX, midY)
  const visible: { t: Tile; x: number; y: number; cellPx: number; starPx: number; d: number }[] = []

  // Taille de référence, la même pour toutes les étoiles (l'espacement type) : les seuils d'étiquettes dépendent donc du
  // zoom seulement. Une étoile isolée n'a pas son nom plus tôt que les autres.
  let ref = Infinity
  for (const t of g.tiles.values()) ref = Math.min(ref, t.equivRadius / 2.2)
  const cellPx = ref * view.scale
  // Rien de loin (piste B) : les noms n'apparaissent qu'à partir de 1,7 fois le zoom de la vue d'ensemble, quel que soit
  // le nombre de dons. Vue d'ensemble : l'ellipse de la galaxie cadrée dans le canvas (comme frameExtent).
  const fit = (Math.min(W / UNIVERSE_RADIUS, H / (UNIVERSE_RADIUS * 0.6)) * 0.9) / 2
  const zoomK = view.scale / fit
  const gate = smooth(zoomK, 1.7, 2.3)
  const medalGate = smooth(zoomK, 2.6, 3.4)

  for (const t of g.tiles.values()) {
    const x = t.labelCenter[0] * view.scale + view.ox
    const y = t.labelCenter[1] * view.scale + view.oy
    if (x < -cellPx - 80 || y < -cellPx - 80 || x > W + 80 || y > H + 80) continue
    const starPx = starSizePx(t, view.scale, u)
    visible.push({ t, x, y, cellPx, starPx, d: Math.hypot(x - midX, y - midY) / diag })
  }

  // Étoiles
  for (const v of visible) {
    const dim = g.focusId && g.focusId !== v.t.id ? 0.45 : 1
    // Étoile choisie, hors des pages animées (aperçu du don, merci) : un éclat fixe, sans anneau
    paintStar(ctx, v.x, v.y, v.starPx, g.colorsOf(v.t.id).rgb, dim, g.focusId === v.t.id ? 0.7 : 0, 0, u)
  }

  // Étiquettes : les plus proches du centre de l'écran d'abord ; une étiquette qui en chevaucherait une autre est omise
  const placed: [number, number, number, number][] = []
  const free = (r: [number, number, number, number]) => !placed.some(p => r[0] < p[2] && r[2] > p[0] && r[1] < p[3] && r[3] > p[1])
  // L'étoile choisie d'abord (rien ne la recouvre), puis les plus proches du centre de l'écran
  visible.sort((a, b) => (b.t.id === g.focusId ? 1 : 0) - (a.t.id === g.focusId ? 1 : 0) || a.d - b.d)
  ctx.save()
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  for (const v of visible) {
    if (v.t.id === g.stageId) continue
    const focused = g.focusId === v.t.id
    // Près du centre de l'écran seulement (sauf l'étoile choisie)
    const nearness = focused ? 1 : 1 - smooth(v.d, 0.42, 0.62)
    const aName = (focused ? 1 : smooth(v.cellPx, NAME_FROM * u, NAME_FULL * u) * gate) * nearness
    if (aName <= 0.02) continue
    const p = g.pieces.get(v.t.id)
    const name = p?.name ?? g.anon
    // Médaillon seulement s'il a quelque chose à montrer (photo ou initiales) : pas pour un don anonyme
    const medal = p && (p.photoUrl || p.name) ? smooth(v.cellPx, MEDAL_FROM * u, MEDAL_FULL * u) * (focused ? 1 : medalGate) * nearness : 0
    const medalR = medal > 0 ? clamp(v.cellPx * 0.42, 12 * u, 64 * u) : 0
    const showMsg = !!p?.message && v.cellPx >= MESSAGE_FROM * u && (focused || medalGate > 0.5)

    const nameSize = clamp(v.cellPx * 0.2, 11 * u, 17 * u)
    ctx.font = `600 ${nameSize}px ${g.fontDisplay}`
    const nameW = ctx.measureText(name).width
    const lx = v.x + v.starPx * 1.6 + 6 * u
    const msgSize = nameSize * 0.82
    const msgLines = showMsg ? wrap(ctx, `${g.quotes[0]}${p!.message}${g.quotes[1]}`, `400 ${msgSize}px ${g.fontDisplay}`, clamp(v.cellPx * 2.2, 140 * u, 260 * u), 3) : []
    ctx.font = `600 ${nameSize}px ${g.fontDisplay}`
    const textW = Math.max(nameW, ...msgLines.map(l => l.w))
    const textH = nameSize * 1.2 + msgLines.length * msgSize * 1.25
    const rect: [number, number, number, number] = [lx - 2, v.y - nameSize * 0.7, lx + textW + 4, v.y - nameSize * 0.7 + textH + 4]
    const medalRect: [number, number, number, number] | null = medalR > 0 ? [v.x - medalR - 2, v.y - v.starPx - 8 * u - medalR * 2 - 2, v.x + medalR + 2, v.y - v.starPx - 6 * u] : null
    if (!focused && (!free(rect) || (medalRect && !free(medalRect)))) continue
    placed.push(rect)
    if (medalRect) placed.push(medalRect)

    if (medalR > 0 && p) drawMedal(ctx, v.x, v.y - v.starPx - 8 * u - medalR, medalR, p, g, v.t.id, medal, u)

    ctx.globalAlpha = aName
    ctx.shadowColor = 'rgba(0,0,0,0.7)'
    ctx.shadowBlur = 6 * u
    ctx.font = `600 ${nameSize}px ${g.fontDisplay}`
    ctx.fillStyle = p?.name ? '#fff8ea' : 'rgba(255,248,234,0.7)'
    ctx.fillText(name, lx, v.y)
    if (msgLines.length) {
      ctx.font = `400 ${msgSize}px ${g.fontDisplay}`
      ctx.fillStyle = 'rgba(255,248,235,0.86)'
      msgLines.forEach((l, i) => ctx.fillText(l.text, lx, v.y + nameSize * 1.15 + i * msgSize * 1.25))
    }
    ctx.shadowBlur = 0
    ctx.globalAlpha = 1
  }
  ctx.restore()
}

function wrap(ctx: CanvasRenderingContext2D, text: string, font: string, maxW: number, maxLines: number): { text: string; w: number }[] {
  ctx.font = font
  const out: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width > maxW && line) {
      out.push(line)
      line = word
    } else line = test
  }
  if (line) out.push(line)
  if (out.length > maxLines) {
    out.length = maxLines
    let last = out[maxLines - 1]
    while (ctx.measureText(last + '…').width > maxW && last.length) last = last.slice(0, -1)
    out[maxLines - 1] = last + '…'
  }
  return out.map(t => ({ text: t, w: ctx.measureText(t).width }))
}

/** Médaillon au-dessus de l'étoile : la photo (ou les initiales), cerclée de la couleur du don. */
function drawMedal(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, p: GalaxyPiece, g: GalaxyScene, id: string, alpha: number, u: number) {
  const col = g.colorsOf(id)
  const img = p.photoUrl ? g.imageOf(p.photoUrl) : null
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = col.base
  ctx.fill()
  if (img) {
    const iw = (img as HTMLImageElement).naturalWidth || (img as HTMLCanvasElement).width || 1
    const ih = (img as HTMLImageElement).naturalHeight || (img as HTMLCanvasElement).height || 1
    const s = (2 * r) / Math.min(iw, ih)
    ctx.save()
    ctx.clip()
    ctx.drawImage(img, x - (iw * s) / 2, y - (ih * s) / 2, iw * s, ih * s)
    ctx.restore()
  } else if (p.name) {
    const ini = p.name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(w => w[0])
      .filter((_, i, a) => i === 0 || i === a.length - 1)
      .join('')
      .toUpperCase()
    ctx.fillStyle = col.core
    ctx.font = `600 ${r * 0.78}px ${g.fontDisplay}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(ini, x, y + r * 0.04)
  }
  ctx.lineWidth = Math.max(1.5 * u, r * 0.07)
  ctx.strokeStyle = col.core
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}
