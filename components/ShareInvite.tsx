'use client'

// « Invitez quelqu'un à prendre sa place » : le bloc de partage après un don (page de remerciement, bienvenue sur le vitrail,
// « Mon fragment »). Un seul bouton : le menu de partage du téléphone (navigator.share) ; sans lui (ordinateur) ou s'il
// échoue, le texte et le lien sont copiés. Annuler le menu de partage n'est pas une erreur : rien ne s'affiche.
// Le lien ne porte qu'une provenance fixe (lib/share.ts) : jamais le jeton du lien magique, rien de propre au donateur.

import { useState, useSyncExternalStore } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { publicLink } from '@/lib/links'
import { donorSharePath } from '@/lib/share'
import { useOrg } from '@/lib/useOrg'
import type { Locale } from '@/i18n/config'

const noSubscribe = () => () => {}
const hasNativeShare = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function'

/** Le texte et le lien à partager, et le geste du bouton (partage natif, sinon copie). */
export function useDonorShare(o: { donorId?: string | null; named: boolean }) {
  const t = useTranslations('partageDon')
  const org = useOrg()
  const locale = useLocale() as Locale
  const [copied, setCopied] = useState(false)

  const share = async () => {
    const url = publicLink(donorSharePath({ donorId: o.donorId, named: o.named, locale }))
    // La voix du donateur qui écrit à ses proches (tutoiement) ; le nom du donateur n'y est jamais
    const text = t('message', { org: org.name })
    if (hasNativeShare()) {
      try {
        await navigator.share({ title: org.name, text, url })
        return
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return // annulé par la personne
        // Autre échec (geste refusé, navigateur intégré d'une application…) : on copie
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 2400)
    } catch {}
  }

  return { share, copied }
}

/** Libellé du bouton : « Partager le vitrail » (téléphone) ou « Copier le lien » (sans partage natif), puis « Lien copié ». */
function useButtonLabel(copied: boolean) {
  const t = useTranslations('partageDon')
  // Lu après l'hydratation (le rendu du serveur ne connaît pas le navigateur)
  const native = useSyncExternalStore(noSubscribe, hasNativeShare, () => false)
  return copied ? t('copie') : native ? t('bouton') : t('copier')
}

/** Bloc des pages claires à cartes (/merci : carte mise en avant ; /m : carte discrète, bouton secondaire). */
export function ShareInvite({ donorId, named, quiet = false, className = '' }: { donorId?: string | null; named: boolean; quiet?: boolean; className?: string }) {
  const t = useTranslations('partageDon')
  const { share, copied } = useDonorShare({ donorId, named })
  const label = useButtonLabel(copied)
  return (
    <section id="partager" className={`card space-y-3 text-left text-sm ${className}`} style={quiet ? undefined : { borderColor: 'rgba(255,226,168,0.5)' }}>
      <div>
        <b className="text-[15px]" style={quiet ? undefined : { color: '#FFE2A8' }}>
          {t('titre')}
        </b>
        <p className="muted mt-1">{t('sousTitre')}</p>
      </div>
      <button type="button" className={quiet ? 'btn btn-ghost' : 'btn'} onClick={() => void share()}>
        {label}
      </button>
      <p role="status" aria-live="polite" className="sr-only">
        {copied ? t('copie') : ''}
      </p>
    </section>
  )
}

/** Variante du panneau de bienvenue du vitrail (styles en ligne, comme le reste du panneau). */
export function ShareInviteInline({ donorId, named, buttonStyle }: { donorId?: string | null; named: boolean; buttonStyle: React.CSSProperties }) {
  const t = useTranslations('partageDon')
  const { share, copied } = useDonorShare({ donorId, named })
  const label = useButtonLabel(copied)
  return (
    <div style={{ display: 'grid', gap: 8, padding: 12, borderRadius: 12, background: 'rgba(240,178,74,0.08)', border: '1px solid rgba(240,178,74,0.4)' }}>
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.45, color: 'rgba(255,255,255,0.8)' }}>
        <b style={{ color: '#F4EFE6' }}>{t('titre')}</b> {t('sousTitre')}
      </p>
      <button type="button" onClick={() => void share()} style={buttonStyle}>
        {label}
      </button>
      <span role="status" aria-live="polite" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
        {copied ? t('copie') : ''}
      </span>
    </div>
  )
}
