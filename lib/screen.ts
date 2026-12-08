import type { ScreenSettings } from './types'

// Réglages du grand écran (/ecran, /screen), choisis dans la console (Diffuser › Écrans ; Mika, 8 déc. 2026).
// Pur : lu par le serveur (vitraux.screen_settings) et par l'écran. Toute valeur absente ou inconnue prend la valeur
// par défaut, qui est l'écran d'avant ces réglages : coin à droite, présentation, montant et « pourquoi donner » affichés.

export const DEFAULT_SCREEN: ScreenSettings = { corner: 'right', presentation: true, montant: true, pourquoi: true }

export function normalizeScreen(raw: unknown): ScreenSettings {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const flag = (k: keyof ScreenSettings) => (typeof o[k] === 'boolean' ? (o[k] as boolean) : (DEFAULT_SCREEN[k] as boolean))
  return { corner: o.corner === 'left' ? 'left' : 'right', presentation: flag('presentation'), montant: flag('montant'), pourquoi: flag('pourquoi') }
}

/** Réglages envoyés par la console : chaque clé doit avoir le bon type (sinon : refusé, rien n'est écrit). */
export function parseScreen(raw: unknown): ScreenSettings | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  if (o.corner !== 'right' && o.corner !== 'left') return null
  if (typeof o.presentation !== 'boolean' || typeof o.montant !== 'boolean' || typeof o.pourquoi !== 'boolean') return null
  return { corner: o.corner, presentation: o.presentation, montant: o.montant, pourquoi: o.pourquoi }
}
