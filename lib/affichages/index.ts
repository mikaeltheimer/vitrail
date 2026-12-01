// lib/affichages/index.ts
// Les façons de montrer les dons d'un vitrail. Toutes produisent des `Tile` (lib/tiling.ts) : le clic, le zoom, le focus,
// les photos, les étiquettes et les mini-cartes marchent donc pour toutes. Ce qui change d'un affichage à l'autre :
// la disposition (où va chaque don), le rendu d'une pièce et l'ambiance autour.
//
// Labo (30 nov. 2026) : l'affichage se choisit seulement par l'adresse, `?affichage=bulles` ou `?affichage=galaxie`,
// comme `?echelle=`.
// Rien en base ; le vitrail reste l'affichage de tout le monde.

export const AFFICHAGES = ['vitrail', 'bulles', 'galaxie'] as const
export type Affichage = (typeof AFFICHAGES)[number]

const isAffichage = (v: string): v is Affichage => (AFFICHAGES as readonly string[]).includes(v)

/** Affichage imposé par l'adresse (`?affichage=bulles`), sinon null. */
export function affichageOverride(): Affichage | null {
  if (typeof window === 'undefined') return null
  const v = (new URLSearchParams(window.location.search).get('affichage') ?? '').trim().toLowerCase()
  return isAffichage(v) ? v : null
}

/** Affichage en vigueur sur la page. */
export function currentAffichage(): Affichage {
  return affichageOverride() ?? 'vitrail'
}
