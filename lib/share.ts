// Partage du vitrail par un donateur, après son don (remerciement, vitrail, « Mon fragment », reçu).
//
// Le lien partagé ne porte qu'une provenance FIXE (?src=partage-donateur) : « D'où viennent les dons » en compte les visites
// et les dons, en totaux seulement. Aucun code propre au donateur (aucun classement voulu, rien à recueillir de plus) et
// jamais le jeton du lien magique (/m/<jeton>), qui donne le droit de modifier le fragment.

import type { Locale } from '@/i18n/config'

/** Provenance des visites et des dons venus d'un partage de donateur (ligne « Partages des donateurs » de la console). */
export const DONOR_SHARE_CHANNEL = 'partage-donateur'

/**
 * Chemin du lien partagé. Donateur nommé : le lien ouvre son fragment (?d=). Donateur anonyme : le vitrail seul, pour ne pas
 * révéler à ses proches lequel est le sien. La langue est celle de la personne qui partage (aperçu du lien dans sa langue).
 */
export function donorSharePath(o: { donorId?: string | null; named: boolean; locale: Locale }): string {
  const d = o.named && o.donorId ? `d=${encodeURIComponent(o.donorId)}&` : ''
  return `/vitrail?${d}src=${DONOR_SHARE_CHANNEL}&lang=${o.locale}`
}

/**
 * Ordinateur : les liens de partage proposés sous « Copier le lien ». Facebook et LinkedIn ne prennent que l'adresse (le
 * texte vient de l'image et du titre de la page) ; X et le courriel prennent aussi le texte. Pas d'Instagram : aucun
 * partage de lien depuis le Web n'y existe (les liens n'y sont pas cliquables dans les publications).
 */
export function shareTargets(o: { url: string; text: string; title: string }): { key: 'facebook' | 'linkedin' | 'x' | 'courriel'; label: string; href: string }[] {
  const u = encodeURIComponent(o.url)
  return [
    { key: 'facebook', label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { key: 'linkedin', label: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}` },
    { key: 'x', label: 'X', href: `https://x.com/intent/post?text=${encodeURIComponent(o.text)}&url=${u}` },
    { key: 'courriel', label: 'Courriel', href: `mailto:?subject=${encodeURIComponent(o.title)}&body=${encodeURIComponent(`${o.text} ${o.url}`)}` },
  ]
}
