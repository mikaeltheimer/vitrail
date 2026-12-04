import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { accessRole, currentAccount } from '@/lib/auth'
import { resolveTenant } from '@/lib/tenant'
import Borne from '@/components/console/Borne'

export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('borne')
  return { title: t('metaTitre'), robots: { index: false } }
}

// Borne de don comptant : ouverte depuis la console (Dons), par un membre de l'équipe (propriétaire ou bénévole) de
// CET organisme. La page ne charge AUCUNE donnée de la console : elle ne fait qu'envoyer un don (action addCash, kiosk).
// Pas connecté ou pas membre : retour à la console, qui demande la connexion.
export default async function BornePage() {
  const h = await headers()
  const host = h.get('x-forwarded-host') || h.get('host') || 'localhost'
  const r = await resolveTenant(new Request(`https://${host}/admin/borne`, { headers: h }))
  if (!('tenant' in r)) notFound()
  const account = await currentAccount()
  if (!account || !(await accessRole(account.id, r.tenant.org))) redirect('/admin')
  return <Borne />
}
