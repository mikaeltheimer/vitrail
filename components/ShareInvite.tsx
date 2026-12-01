'use client'

// « Invitez vos proches à soutenir {org} » : le bloc de partage après un don (page de remerciement, bienvenue sur le vitrail,
// « Mon fragment »).
// - Téléphone et tablette (pointeur tactile) : un seul bouton, le menu de partage du téléphone (navigator.share), qui offre
//   Messages, WhatsApp, Messenger, Instagram… Sans lui, ou s'il échoue : copie du texte et du lien. Annuler n'affiche rien.
// - Ordinateur : le menu de partage du système y est peu pratique ; « Copier le lien » en bouton principal, puis Facebook,
//   LinkedIn, X et le courriel. Pas d'Instagram : aucun partage de lien depuis le Web n'y existe.
// Le lien ne porte qu'une provenance fixe (lib/share.ts) : jamais le jeton du lien magique, rien de propre au donateur.

import { useState, useSyncExternalStore } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { publicLink } from '@/lib/links'
import { donorSharePath, shareTargets } from '@/lib/share'
import { useOrg } from '@/lib/useOrg'
import type { Locale } from '@/i18n/config'

const noSubscribe = () => () => {}
const hasNativeShare = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function'
const isTouch = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

/** Le lien, le texte, le mode (téléphone ou ordinateur) et les gestes. Tout est lu après l'hydratation. */
function useDonorShare(o: { donorId?: string | null; named: boolean }) {
  const t = useTranslations('partageDon')
  const org = useOrg()
  const locale = useLocale() as Locale
  const [copied, setCopied] = useState(false)
  const path = donorSharePath({ donorId: o.donorId, named: o.named, locale })
  const url = useSyncExternalStore(noSubscribe, () => publicLink(path), () => '')
  const touch = useSyncExternalStore(noSubscribe, isTouch, () => true)
  const native = useSyncExternalStore(noSubscribe, hasNativeShare, () => false)
  // La voix du donateur qui écrit à ses proches (tutoiement) ; le nom du donateur n'y est jamais
  const text = t('message', { org: org.name })

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${text} ${url}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 2400)
    } catch {}
  }

  const share = async () => {
    if (native) {
      try {
        await navigator.share({ title: org.name, text, url })
        return
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return // annulé par la personne
        // Autre échec (geste refusé, navigateur intégré d'une application…) : on copie
      }
    }
    await copy()
  }

  return { url, text, title: org.name, mobile: touch && native, copied, copy, share }
}

interface Styles {
  primary: { className?: string; style?: React.CSSProperties }
  secondary: { className?: string; style?: React.CSSProperties }
}

/** Les boutons : un seul sur téléphone ; sur ordinateur, « Copier le lien » puis les réseaux et le courriel. */
function ShareActions({ donorId, named, styles }: { donorId?: string | null; named: boolean; styles: Styles }) {
  const t = useTranslations('partageDon')
  const s = useDonorShare({ donorId, named })
  const status = (
    <span role="status" aria-live="polite" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
      {s.copied ? t('copie') : ''}
    </span>
  )
  if (s.mobile) {
    return (
      <>
        <button type="button" onClick={() => void s.share()} {...styles.primary}>
          {s.copied ? t('copie') : t('bouton')}
        </button>
        {status}
      </>
    )
  }
  const targets = shareTargets({ url: s.url, text: s.text, title: s.title })
  return (
    <>
      <button type="button" onClick={() => void s.copy()} {...styles.primary}>
        {s.copied ? t('copie') : t('copier')}
      </button>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 }}>
        {targets.map(x => {
          const label = x.key === 'courriel' ? t('courriel') : x.label
          return (
            <a key={x.key} href={x.href} target={x.key === 'courriel' ? undefined : '_blank'} rel="noopener noreferrer" aria-label={t('surReseau', { reseau: label })} {...styles.secondary}>
              {label}
            </a>
          )
        })}
      </div>
      {status}
    </>
  )
}

/** Bloc des pages à cartes (/merci : carte mise en avant ; /m : carte discrète, bouton secondaire). */
export function ShareInvite({ donorId, named, quiet = false, className = '' }: { donorId?: string | null; named: boolean; quiet?: boolean; className?: string }) {
  const t = useTranslations('partageDon')
  const org = useOrg()
  return (
    <section id="partager" className={`card space-y-3 text-left text-sm ${className}`} style={quiet ? undefined : { borderColor: 'rgba(255,226,168,0.5)' }}>
      <div>
        <b className="text-[15px]" style={quiet ? undefined : { color: '#FFE2A8' }}>
          {t('titre', { org: org.name })}
        </b>
        <p className="muted mt-1">{t('sousTitre')}</p>
      </div>
      <ShareActions donorId={donorId} named={named} styles={{ primary: { className: quiet ? 'btn btn-ghost' : 'btn' }, secondary: { className: 'btn btn-ghost !px-2 !py-2.5 !text-sm no-underline' } }} />
    </section>
  )
}

/** Variante du panneau de bienvenue du vitrail (styles en ligne, comme le reste du panneau). */
export function ShareInviteInline({ donorId, named, buttonStyle, linkStyle }: { donorId?: string | null; named: boolean; buttonStyle: React.CSSProperties; linkStyle: React.CSSProperties }) {
  const t = useTranslations('partageDon')
  const org = useOrg()
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8, padding: 12, borderRadius: 12, background: 'rgba(240,178,74,0.08)', border: '1px solid rgba(240,178,74,0.4)' }}>
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.45, color: 'rgba(255,255,255,0.8)' }}>
        <b style={{ display: 'block', color: '#F4EFE6' }}>{t('titre', { org: org.name })}</b>
        {t('sousTitre')}
      </p>
      <ShareActions donorId={donorId} named={named} styles={{ primary: { style: buttonStyle }, secondary: { style: { ...linkStyle, textAlign: 'center', textDecoration: 'none', padding: '9px 6px', fontSize: 13 } } }} />
    </div>
  )
}
