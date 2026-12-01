// lib/affichages/bulles.ts
// Affichage « bulles » : chaque don est une bulle de verre dont l'aire suit le même poids que les pièces du vitrail
// (pieceWeights : montant ^ exposant, avec un plancher). Les bulles forment un nuage rond, sans se toucher.
//
// Disposition : départ en spirale de tournesol (ordre mélangé par la graine, grandes et petites mêlées), puis quelques
// centaines de passes qui écartent les bulles qui se chevauchent et les ramènent doucement vers le centre. Grille
// spatiale : le coût reste proportionnel au nombre de dons. Déterministe pour une même graine.
//
// Rendu : la pièce de verre habituelle (photo peinte, lueur), sans plomb, avec un liseré de lumière et un reflet.
// Mouvement : les bulles ne bougent pas (le clic et les étiquettes restent exacts) ; seuls les reflets glissent
// lentement, ce qui donne l'impression de flotter. Rien ne bouge si le mouvement est réduit.

import { UNIVERSE_RADIUS, mulberry32, type Point, type Tile, type TileData, type TilingItem } from '../tiling'
import type { GlassColors } from '../glass'

/** Part du disque couverte par les bulles (le reste est le vide entre elles). */
const FILL = 0.66
/** Espace minimal entre deux bulles, en unités monde (le disque fait 1000 de rayon). */
const GAP = 7
/** Nombre de côtés du polygone d'une bulle (chemin, mini-cartes, photo découpée). */
const SIDES = 64
const PASSES = 260
/**
 * Part de la vraie photo (en couleurs) sur une bulle, au plus, même de près ou sélectionnée. Le reste est la photo
 * peinte dans la couleur du verre : c'est ce voile qui fait la bulle. (Vitrail : jusqu'à 1, la vraie photo.)
 * La fiche du donateur, à côté, montre toujours la vraie photo.
 */
export const BUBBLE_MAX_REVEAL = 0.25

function circlePoly(cx: number, cy: number, r: number): Point[] {
  const p: Point[] = []
  for (let i = 0; i < SIDES; i++) {
    const a = (i / SIDES) * Math.PI * 2
    p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
  }
  return p
}

/** Disposition des bulles : mêmes entrées et même sortie que computeTileData (lib/tiling.ts). */
export function computeBubbleData(items: TilingItem[], seed: number): TileData[] {
  const n = items.length
  if (n === 0) return []
  const rand = mulberry32(seed)
  const R = UNIVERSE_RADIUS
  const totalW = items.reduce((a, it) => a + Math.max(it.weight, 0), 0) || 1
  // Aire d'une bulle ∝ poids ; l'ensemble couvre FILL du disque
  const k = (FILL * R * R) / totalW
  const radii = items.map(it => Math.sqrt(Math.max(it.weight, 0) * k))
  // Une seule bulle : elle prend presque tout le disque
  if (n === 1) radii[0] = R * 0.82

  // Ordre de départ mélangé : les grandes ne sont pas toutes au centre
  const order = items.map((_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  const x = new Float64Array(n)
  const y = new Float64Array(n)
  const golden = Math.PI * (3 - Math.sqrt(5))
  const turn = rand() * Math.PI * 2
  order.forEach((idx, j) => {
    const rho = R * 0.92 * Math.sqrt((j + 0.5) / n)
    const th = turn + j * golden
    x[idx] = Math.cos(th) * rho
    y[idx] = Math.sin(th) * rho
  })

  // Grille spatiale : cases de la taille d'une bulle moyenne ; une bulle est inscrite dans toutes les cases qu'elle
  // touche (un très gros don ne rend pas la grille inutile). `seen` évite de traiter deux fois la même paire.
  const meanR = radii.reduce((a, b) => a + b, 0) / n
  const cell = Math.max(2 * meanR + GAP, 1)
  const key = (gx: number, gy: number) => (gx + 4096) * 8192 + (gy + 4096)
  const seen = new Int32Array(n).fill(-1)
  const extra = 240 // passes de séparation seule, au besoin, après la gravité
  for (let pass = 0; pass < PASSES + extra; pass++) {
    const settling = pass >= PASSES
    const grid = new Map<number, number[]>()
    const cellsOf: number[][] = []
    for (let i = 0; i < n; i++) {
      const e = radii[i] + GAP
      const gx0 = Math.floor((x[i] - e) / cell)
      const gx1 = Math.floor((x[i] + e) / cell)
      const gy0 = Math.floor((y[i] - e) / cell)
      const gy1 = Math.floor((y[i] + e) / cell)
      const mine: number[] = []
      for (let gx = gx0; gx <= gx1; gx++)
        for (let gy = gy0; gy <= gy1; gy++) {
          const kk = key(gx, gy)
          mine.push(kk)
          const list = grid.get(kk)
          if (list) list.push(i)
          else grid.set(kk, [i])
        }
      cellsOf.push(mine)
    }
    seen.fill(-1)
    let moved = 0
    for (let i = 0; i < n; i++) {
      for (const kk of cellsOf[i]) {
        const list = grid.get(kk)
        if (!list) continue
        for (const j of list) {
          if (j <= i || seen[j] === i) continue
          seen[j] = i
          let dx = x[j] - x[i]
          let dy = y[j] - y[i]
          let d = Math.hypot(dx, dy)
          const min = radii[i] + radii[j] + GAP
          if (d >= min) continue
          if (d < 1e-6) {
            const a = rand() * Math.PI * 2
            dx = Math.cos(a)
            dy = Math.sin(a)
            d = 1
          }
          // Chacune recule en proportion inverse de sa taille : les grandes bougent moins
          const push = (min - d) / d
          const wi = radii[j] / (radii[i] + radii[j])
          const wj = 1 - wi
          x[i] -= dx * push * wi
          y[i] -= dy * push * wi
          x[j] += dx * push * wj
          y[j] += dy * push * wj
          moved++
        }
      }
    }
    // Gravité douce vers le centre (le nuage reste rond et serré), plus forte au début ; aucune à la fin,
    // pour que les dernières passes ne fassent que séparer
    if (settling) {
      if (moved === 0) break
      continue
    }
    const g = pass < PASSES * 0.7 ? 0.012 : 0.003
    for (let i = 0; i < n; i++) {
      x[i] *= 1 - g
      y[i] *= 1 - g
    }
  }

  // Le nuage occupe le disque de l'univers : on le recentre et on le met à l'échelle (la caméra vise ce disque)
  let sx = 0
  let sy = 0
  for (let i = 0; i < n; i++) {
    sx += x[i]
    sy += y[i]
  }
  sx /= n
  sy /= n
  let ext = 0
  for (let i = 0; i < n; i++) ext = Math.max(ext, Math.hypot(x[i] - sx, y[i] - sy) + radii[i])
  const s = ext > 0 ? (R * 0.985) / ext : 1

  return items.map((it, i) => {
    const cx = (x[i] - sx) * s
    const cy = (y[i] - sy) * s
    const r = radii[i] * s
    return {
      id: it.id,
      poly: circlePoly(cx, cy, r),
      bbox: [cx - r, cy - r, cx + r, cy + r] as [number, number, number, number],
      centroid: [cx, cy] as Point,
      area: Math.PI * r * r,
      equivRadius: r,
      labelCenter: [cx, cy] as Point,
      inRadius: r,
    }
  })
}

// ---------- Rendu d'une bulle (après la pièce de verre, sans plomb) ----------

/** Liseré de lumière au bord de la bulle. Transformation caméra déjà posée. */
export function drawBubbleRim(ctx: CanvasRenderingContext2D, tile: Tile, colors: GlassColors, zoom: number, sizePx: number) {
  if (!tile.path || sizePx < 3) return
  const [cx, cy] = tile.labelCenter
  const r = tile.inRadius
  ctx.save()
  ctx.lineWidth = Math.min(2.2, 0.6 + sizePx * 0.02) / zoom
  ctx.strokeStyle = colors.core
  ctx.globalAlpha *= 0.55
  ctx.beginPath()
  ctx.arc(cx, cy, r - ctx.lineWidth / 2, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}

// ---------- Ambiance « espace » ----------

interface Star {
  u: number // position dans un carreau de ciel (0 à 1), répété sur tout l'écran
  v: number
  s: number
  ph: number
}
/** Côté du carreau de ciel, en px : les étoiles se répètent tous les SKY_TILE px. */
const SKY_TILE = 900
/** Les étoiles suivent la caméra beaucoup moins vite que les bulles (profondeur). */
const SKY_PARALLAX = 0.12
interface Sheen {
  x: number
  y: number
  r: number
  ph: number
}

/**
 * Ambiance des bulles : un fond de ciel discret (quelques étoiles, halo de la couleur dominante), sans rayons ni cadre
 * de pierre. Devant : les reflets des bulles, qui glissent lentement. Mêmes méthodes que `Ambience` (lib/glass.ts).
 */
export class SpaceAmbience {
  private stars: Star[] = []
  private sheens: Sheen[] = []
  private dom: [number, number, number] = [140, 110, 200]

  /**
   * `galaxy` : variante de la galaxie (lib/affichages/galaxie.ts) — pas de reflets (ce ne sont pas des bulles), mais un
   * noyau lumineux au centre, là où sont les premiers donateurs, visible à tous les niveaux de zoom.
   */
  constructor(private readonly galaxy = false) {}

  rebuild(tiles: Iterable<Tile>, colorOf: (t: Tile) => GlassColors, radius: number) {
    let r = 0
    let g = 0
    let b = 0
    let A = 0
    this.sheens = []
    for (const t of tiles) {
      const c = colorOf(t).rgb
      r += c[0] * t.area
      g += c[1] * t.area
      b += c[2] * t.area
      A += t.area
      if (!this.galaxy) this.sheens.push({ x: t.labelCenter[0] / radius, y: t.labelCenter[1] / radius, r: t.inRadius / radius, ph: (t.labelCenter[0] * 13.7 + t.labelCenter[1] * 7.3) % 6.2832 })
    }
    if (A > 0) this.dom = [r / A, g / A, b / A]
    if (this.stars.length === 0) {
      const rand = mulberry32(7)
      for (let i = 0; i < 110; i++) this.stars.push({ u: rand(), v: rand(), s: 0.4 + rand() * 1.1, ph: rand() * 6.2832 })
    }
  }

  /**
   * Derrière les bulles : le ciel, à tous les niveaux de zoom. Les étoiles sont posées sur l'écran (pas dans le monde) :
   * elles ne s'écartent pas quand on zoome et glissent un peu quand on se déplace. Le halo de la couleur dominante,
   * lui, suit l'ambiance (`a`, 0 quand on zoome).
   */
  drawBehind(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, W: number, H: number, a: number, now: number, _dt: number, reduced: boolean) {
    if (a > 0) {
      const [dr, dg, db] = this.dom.map(Math.round)
      const halo = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 1.9)
      halo.addColorStop(0, `rgba(${dr},${dg},${db},${0.16 * a})`)
      halo.addColorStop(1, `rgba(${dr},${dg},${db},0)`)
      ctx.fillStyle = halo
      ctx.fillRect(0, 0, W, H)
    }
    if (this.galaxy) {
      // Noyau : chaud au centre, teinté de la couleur dominante autour ; aplati comme la galaxie vue de biais
      const [dr, dg, db] = this.dom.map(Math.round)
      ctx.save()
      ctx.translate(cx, cy)
      ctx.scale(1, 0.8)
      const core = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.62)
      core.addColorStop(0, 'rgba(255,226,190,0.24)')
      core.addColorStop(0.35, `rgba(${dr},${dg},${db},0.1)`)
      core.addColorStop(1, `rgba(${dr},${dg},${db},0)`)
      ctx.fillStyle = core
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    const T = SKY_TILE
    const mod = (v: number) => ((v % T) + T) % T
    const ox = mod((cx - W / 2) * SKY_PARALLAX)
    const oy = mod((cy - H / 2) * SKY_PARALLAX)
    for (const st of this.stars) {
      const tw = reduced ? 0.7 : 0.55 + 0.45 * Math.sin(now * 0.0009 + st.ph)
      ctx.fillStyle = `rgba(255,246,228,${0.45 * tw})`
      for (let x = mod(st.u * T + ox) - T; x < W + 4; x += T) {
        if (x < -4) continue
        for (let y = mod(st.v * T + oy) - T; y < H + 4; y += T) {
          if (y < -4) continue
          ctx.beginPath()
          ctx.arc(x, y, st.s, 0, 6.2832)
          ctx.fill()
        }
      }
    }
  }

  /** Devant les bulles, avec le reste de l'ambiance : rien (le volume des bulles est dessiné par drawVolume, à tout zoom). */
  drawFront() {}

  /**
   * Volume des bulles, à tous les niveaux de zoom (contrairement à l'ambiance, qui s'efface quand on s'approche) :
   * une ombre douce sur le bord opposé à la lumière, puis un reflet qui glisse sur le haut de la bulle en 30 à
   * 40 secondes. Immobile si le mouvement est réduit. Coordonnées écran ; seules les bulles visibles sont dessinées.
   */
  drawVolume(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, W: number, H: number, now: number, reduced: boolean) {
    ctx.save()
    for (const s of this.sheens) {
      const br = s.r * r
      if (br < 4) continue
      const bx = cx + s.x * r
      const by = cy + s.y * r
      if (bx + br < 0 || by + br < 0 || bx - br > W || by - br > H) continue
      const ang = reduced ? -2.3 : -2.3 + 0.35 * Math.sin(now * 0.00018 + s.ph)
      const lx = Math.cos(ang)
      const ly = Math.sin(ang)
      // Ombre : plus sombre au bord, du côté opposé au reflet
      const shade = ctx.createRadialGradient(bx + lx * br * 0.35, by + ly * br * 0.35, br * 0.2, bx, by, br)
      shade.addColorStop(0, 'rgba(4,3,10,0)')
      shade.addColorStop(0.62, 'rgba(4,3,10,0)')
      shade.addColorStop(1, 'rgba(4,3,10,0.32)')
      ctx.globalCompositeOperation = 'source-over'
      ctx.fillStyle = shade
      ctx.beginPath()
      ctx.arc(bx, by, br, 0, 6.2832)
      ctx.fill()
      // Reflet
      const hx = bx + lx * br * 0.55
      const hy = by + ly * br * 0.55
      const hr = br * 0.32
      const grad = ctx.createRadialGradient(hx, hy, 0, hx, hy, hr)
      grad.addColorStop(0, 'rgba(255,250,240,0.32)')
      grad.addColorStop(1, 'rgba(255,250,240,0)')
      ctx.globalCompositeOperation = 'lighter'
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(hx, hy, hr, 0, 6.2832)
      ctx.fill()
    }
    ctx.restore()
  }
}
