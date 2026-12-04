'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { useIdentity, useOrg } from '@/lib/useOrg'
import { useMoney } from '@/lib/useI18n'
import { GLASS_COLORS } from '@/lib/config'
import { englishEnabled } from '@/i18n/config'
import FragmentFields from '@/components/vitrail/FragmentFields'
import { useQuestionPicker } from '@/components/vitrail/QuestionPicker'
import LanguageSwitch from '@/components/LanguageSwitch'
import DonationPreview from '@/components/DonationPreview'
import { previewSize } from '@/components/DonLayout'
import type { Snapshot } from '@/lib/types'
import { GOLD, hintStyle, inputStyle, labelStyle, linkButtonStyle, secondaryStyle } from '@/components/vitrail/claimUi'

// Borne de don comptant (/admin/borne). Une personne de l'équipe reçoit l'argent, tape le montant, puis tend l'appareil
// au donateur, qui remplit lui-même son fragment (mêmes champs que le panneau de don en ligne) et son courriel.
// La page ne charge AUCUNE donnée de la console (ni donateurs, ni courriels, ni totaux) : elle ne fait qu'envoyer le don.
// Après chaque don, tout est effacé de l'écran ; retour automatique à l'écran de l'équipe.
// Ordinateur (≥ 1 024 px) : comme /don, l'en-tête et l'aperçu du fragment à gauche (fixes), le formulaire à droite.
// L'aperçu vient de /api/vitrail : les données publiques du vitrail, rien de la console.

type Step = 'equipe' | 'donateur' | 'merci'
const BACK_AFTER_S = 30
const toCents = (s: string) => Math.round((parseFloat(s.replace(',', '.')) || 0) * 100)

export default function Borne() {
  const t = useTranslations('borne')
  const tc = useTranslations('commun')
  const tClaim = useTranslations('claim')
  const org = useOrg()
  const identity = useIdentity()
  const locale = useLocale()
  const money = useMoney()

  const [step, setStep] = useState<Step>('equipe')
  const [amount, setAmount] = useState('')
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [quoteConsent, setQuoteConsent] = useState(false)
  const [color, setColor] = useState<string>(GLASS_COLORS[0].value)
  const [email, setEmail] = useState('')
  const [mailing, setMailing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [thanks, setThanks] = useState<{ name: string; email: boolean } | null>(null)
  const [session, setSession] = useState({ count: 0, cents: 0 })
  const [countdown, setCountdown] = useState(BACK_AFTER_S)
  const picker = useQuestionPicker(org.testimonial.questions)
  const [snap, setSnap] = useState<Snapshot | null>(null)
  const [preview, setPreview] = useState(300)

  useEffect(() => {
    const m = () => setPreview(previewSize(window.innerWidth))
    m()
    window.addEventListener('resize', m)
    return () => window.removeEventListener('resize', m)
  }, [])

  // Le vitrail public, rechargé à chaque nouveau donateur (il inclut les dons de la séance)
  useEffect(() => {
    if (step !== 'donateur') return
    let stop = false
    fetch('/api/vitrail', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => !stop && d && setSnap(d))
      .catch(() => {})
    return () => {
      stop = true
    }
  }, [step])
  const topRef = useRef<HTMLDivElement>(null)

  const cents = toCents(amount)
  const showName = name.trim().length >= 2
  const emailOk = !email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  const valid = cents > 0 && (!name.trim() || showName) && emailOk && !busy
  const bilingual = englishEnabled() && (identity?.locales.length ?? 1) > 1

  // Rien du donateur précédent ne reste à l'écran
  const reset = () => {
    setAmount('')
    setName('')
    setMessage('')
    setQuoteConsent(false)
    setColor(GLASS_COLORS[Math.floor(Math.random() * GLASS_COLORS.length)].value)
    setEmail('')
    setMailing(false)
    setError(null)
    setThanks(null)
    setStep('equipe')
  }

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [step])

  // Merci : retour automatique à l'écran de l'équipe (le décompte part de submit)
  const resetRef = useRef(reset)
  useEffect(() => {
    resetRef.current = reset
  })
  useEffect(() => {
    if (step !== 'merci') return
    const id = setInterval(() => {
      setCountdown(s => {
        if (s <= 1) setTimeout(() => resetRef.current(), 0)
        return s - 1
      })
    }, 1000)
    return () => clearInterval(id)
  }, [step])

  const submit = async () => {
    if (!valid) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'addCash',
          kiosk: true,
          source: 'cash',
          amountCents: cents,
          email: email.trim(),
          showName,
          name: showName ? name.trim() : '',
          message: message.trim(),
          quoteConsent: quoteConsent && !!message.trim(),
          question: message.trim() ? picker.question : null,
          color,
          locale,
          mailingConsent: !!email.trim() && mailing,
        }),
      })
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        setError(body.error || t('erreur'))
        return
      }
      setSession(s => ({ count: s.count + 1, cents: s.cents + cents }))
      setThanks({ name: showName ? name.trim() : '', email: !!email.trim() })
      // Le formulaire est vidé tout de suite : seul le merci reste
      setName('')
      setMessage('')
      setEmail('')
      setMailing(false)
      setCountdown(BACK_AFTER_S)
      setStep('merci')
    } catch {
      setError(t('erreur'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main style={pageStyle}>
      <div ref={topRef} style={{ ...columnStyle, maxWidth: step === 'donateur' ? '1140px' : columnStyle.maxWidth }}>
        {step === 'equipe' && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
              <Link href="/admin" style={{ ...linkButtonStyle, textDecoration: 'none' }}>
                ← {t('console')}
              </Link>
              <span style={{ ...labelStyle, color: GOLD }}>{t('equipeSurtitre')}</span>
            </div>
            <div>
              <h1 className="font-display" style={{ margin: '8px 0 4px', fontSize: '30px' }}>
                {t('equipeTitre')}
              </h1>
              <p style={{ ...hintStyle, margin: 0 }}>{org.name}</p>
            </div>
            <p style={hintStyle}>{t('equipeAide')}</p>
            <form
              style={{ display: 'grid', gap: '16px' }}
              onSubmit={e => {
                e.preventDefault()
                if (cents > 0) setStep('donateur')
              }}
            >
              <label style={{ display: 'grid', gap: '8px' }}>
                <span style={labelStyle}>{t('montant')}</span>
                <input
                  inputMode="decimal"
                  autoComplete="off"
                  required
                  value={amount}
                  onChange={e => setAmount(e.target.value.replace(/[^0-9.,]/g, ''))}
                  placeholder="20"
                  style={{ ...inputStyle, fontSize: '34px', fontWeight: 700, padding: '16px', textAlign: 'center' }}
                />
              </label>
              <button type="submit" disabled={cents <= 0} style={{ ...goldStyle, opacity: cents > 0 ? 1 : 0.45 }}>
                {t('remettre')} →
              </button>
            </form>
            {session.count > 0 && <p style={{ ...hintStyle, fontSize: '15px', textAlign: 'center' }}>{t('seance', { count: session.count, total: money(session.cents) })}</p>}
          </>
        )}

        {step === 'donateur' && (
          <div className="mx-auto grid w-full max-w-[560px] gap-[18px] lg:max-w-none lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:items-start lg:gap-14">
            <aside className="grid gap-[18px] lg:sticky lg:top-10">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
              <button type="button" onClick={() => setStep('equipe')} style={linkButtonStyle}>
                ← {t('retour')}
              </button>
              {bilingual && <LanguageSwitch style={{ ...linkButtonStyle }} />}
            </div>
            <div>
              <h1 className="font-display" style={{ margin: '4px 0 6px', fontSize: '28px', lineHeight: 1.2 }}>
                {t('donateurTitre', { montant: money(cents) })}
              </h1>
              <p style={{ ...hintStyle, margin: 0 }}>{t('donateurSousTitre', { org: org.name })}</p>
            </div>
            {snap && (
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <DonationPreview
                  pieces={snap.pieces}
                  size={preview}
                  draft={{ donorId: null, showName, name: showName ? name.trim() : '', message, photoSrc: null, color, amountCents: cents }}
                />
              </div>
            )}
            </aside>

            <div className="grid min-w-0 gap-[18px]">
            <FragmentFields
              name={name}
              onName={setName}
              message={message}
              onMessage={setMessage}
              quoteConsent={quoteConsent}
              onQuoteConsent={setQuoteConsent}
              picker={picker}
              color={color}
              onColor={setColor}
              photo={null}
            />

            <label style={{ display: 'grid', gap: '8px' }}>
              <span style={labelStyle}>{t('courrielTitre')}</span>
              <input
                type="email"
                inputMode="email"
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                value={email}
                onChange={e => setEmail(e.target.value)}
                style={{ ...inputStyle, fontSize: '18px', padding: '14px' }}
              />
              <span style={{ ...hintStyle, fontSize: '15px' }}>{t('courrielAide')}</span>
            </label>
            {email.trim() && (
              <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', fontSize: '16px', color: 'rgba(255,255,255,0.82)', cursor: 'pointer' }}>
                <input type="checkbox" checked={mailing} onChange={e => setMailing(e.target.checked)} style={{ accentColor: GOLD, marginTop: '3px', width: '20px', height: '20px' }} />
                <span>{tClaim('listeEnvoi', { org: org.name })}</span>
              </label>
            )}

            {error && <p style={{ margin: 0, fontSize: '16px', color: '#f87171' }}>{error}</p>}
            <button type="button" onClick={submit} disabled={!valid} style={{ ...goldStyle, opacity: valid ? 1 : 0.45, cursor: valid ? 'pointer' : 'not-allowed' }}>
              {busy ? t('envoi') : t('ajouter')}
            </button>
            <p style={{ ...hintStyle, fontSize: '15px', textAlign: 'center' }}>
              <Link href="/confidentialite" target="_blank" style={{ color: 'rgba(255,255,255,0.82)' }}>
                {tc('confidentialiteCourt')}
              </Link>
              {' · '}
              <Link href="/conditions" target="_blank" style={{ color: 'rgba(255,255,255,0.82)' }}>
                {tc('conditionsCourt')}
              </Link>
            </p>
            </div>
          </div>
        )}

        {step === 'merci' && thanks && (
          <div style={{ display: 'grid', gap: '18px', textAlign: 'center', paddingTop: '10vh' }}>
            <h1 className="font-display" style={{ margin: 0, fontSize: '38px' }}>
              {thanks.name ? t('merciNom', { nom: thanks.name }) : t('merci')}
            </h1>
            <p style={{ ...hintStyle, fontSize: '19px' }}>{t('merciTexte')}</p>
            {thanks.email && <p style={hintStyle}>{t('merciCourriel')}</p>}
            <button type="button" onClick={reset} style={{ ...secondaryStyle, marginTop: '12px' }}>
              {t('rendre')}
            </button>
            <p style={{ ...hintStyle, fontSize: '14px' }}>{t('retourAuto', { s: Math.max(0, countdown) })}</p>
          </div>
        )}
      </div>
    </main>
  )
}

const pageStyle: CSSProperties = {
  minHeight: '100dvh',
  background: '#0B0A12',
  color: '#F4EFE6',
  fontFamily: "'DM Sans', sans-serif",
  padding: 'clamp(24px, 4vw, 48px) clamp(18px, 3vw, 40px) 48px',
}
const columnStyle: CSSProperties = { maxWidth: '560px', margin: '0 auto', display: 'grid', gap: '18px', alignContent: 'start' }
const goldStyle: CSSProperties = {
  padding: '16px 18px',
  background: GOLD,
  color: '#1A1208',
  border: 0,
  borderRadius: '10px',
  fontFamily: "'DM Sans', sans-serif",
  fontSize: '19px',
  fontWeight: 600,
  cursor: 'pointer',
}
