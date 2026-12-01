// lib/affichages/ambiance.ts
// L'ambiance autour des dons, selon l'affichage. Le vitrail garde la sienne (halo, rayons, poussière, projection,
// cadre de pierre) ; les bulles ont un ciel discret, sans rien qui rappelle une église.

import { Ambience } from '../glass'
import { SpaceAmbience } from './bulles'
import type { Affichage } from './index'

export type AnyAmbience = Ambience | SpaceAmbience

export function makeAmbience(affichage: Affichage): AnyAmbience {
  return affichage === 'bulles' ? new SpaceAmbience() : new Ambience()
}
