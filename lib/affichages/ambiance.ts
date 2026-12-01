// lib/affichages/ambiance.ts
// L'ambiance autour des dons, selon l'affichage. Le vitrail garde la sienne (halo, rayons, poussière, projection,
// cadre de pierre) ; les bulles et la galaxie ont un ciel discret, sans rien qui rappelle une église.

import { Ambience } from '../glass'
import { SpaceAmbience } from './bulles'
import type { Affichage } from './index'

export type AnyAmbience = Ambience | SpaceAmbience

export function makeAmbience(affichage: Affichage): AnyAmbience {
  if (affichage === 'bulles') return new SpaceAmbience()
  if (affichage === 'galaxie') return new SpaceAmbience(true)
  return new Ambience()
}

/**
 * Ce qui donne du volume aux pièces, à tous les niveaux de zoom (l'ambiance, elle, s'efface quand on s'approche).
 * Bulles : ombre et reflet. Vitrail : rien (son verre est plat, comme un vrai vitrail).
 */
export function drawVolume(ambience: AnyAmbience, ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, W: number, H: number, now: number, reduced: boolean) {
  if (ambience instanceof SpaceAmbience) ambience.drawVolume(ctx, cx, cy, r, W, H, now, reduced)
}
