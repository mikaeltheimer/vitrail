import { getDb } from './db'
import { PHOTO_BUCKET } from './photos'
import { forgetIdentity } from './identity'
import { forgetTenantCache } from './tenant'
import { TEXT_FIELDS, TEXT_MAX, parseLocales, type StoredTexts, type TextField } from './identity-shared'
import { isLocale, type Locale } from '@/i18n/config'
import { err, type AppError } from './errors'
import { hasScreenSettings, hasShowTotal } from './schema'
import type { ScreenSettings } from './types'

// L'ATELIER : le vitrail d'entraînement sert aussi à personnaliser le vitrail. On y modifie un BROUILLON de l'identité
// (langues, textes, logo, icône), visible seulement dans l'atelier ; « Publier » le fait passer sur le vrai vitrail.
// Les coordonnées juridiques, le site web et les courriels se règlent dans la console (Réglages), sans brouillon.
//
// organizations.draft (organisme réel) = null (aucun changement en cours) ou
//   { locales, texts, logo_path, icon_path, logoSize, iconSize, showTotal } : copie complète, partie de la version publiée.
// showTotal (montant collecté affiché, Mika, 19 nov. 2026) se publie dans vitraux.show_total du vitrail permanent, celui
// de l'organisme et celui de l'atelier (l'aperçu suit).

export interface Draft {
  locales: Locale[]
  texts: StoredTexts
  logo_path: string | null
  icon_path: string | null
  logoSize: [number, number] | null
  iconSize: [number, number] | null
  /** Absent d'un brouillon d'avant le 19 nov. : la valeur publiée. */
  showTotal?: boolean
}

interface PublishedRow {
  locales: string[] | null
  texts: StoredTexts | null
  logo_path: string | null
  icon_path: string | null
  theme: Record<string, unknown> | null
  draft: Draft | null
  name_fr: string
}

const COLUMNS = 'locales,texts,logo_path,icon_path,theme,draft,name_fr'

async function row(orgId: string): Promise<PublishedRow> {
  const { data, error } = await getDb().from('organizations').select(COLUMNS).eq('id', orgId).single()
  if (error) throw error
  return data as unknown as PublishedRow
}

function publishedAsDraft(r: PublishedRow): Draft {
  return {
    locales: parseLocales(r.locales),
    texts: r.texts ?? {},
    logo_path: r.logo_path,
    icon_path: r.icon_path,
    logoSize: (r.theme?.logoSize as [number, number] | undefined) ?? null,
    iconSize: (r.theme?.iconSize as [number, number] | undefined) ?? null,
  }
}

/** Montant collecté affiché sur le vitrail permanent de l'organisme (vrai sans la migration 2026-12-03). */
async function publishedShowTotal(orgId: string): Promise<boolean> {
  if (!(await hasShowTotal())) return true
  const { data, error } = await getDb().from('vitraux').select('show_total').eq('organization_id', orgId).eq('kind', 'permanent').maybeSingle()
  if (error) throw error
  return (data as { show_total?: boolean } | null)?.show_total !== false
}

/** Le brouillon en cours, ou la version publiée s'il n'y en a pas ; `pending` : des changements attendent d'être publiés. */
export async function loadDraft(orgId: string): Promise<{ draft: Draft; pending: boolean; fallbackName: string }> {
  const r = await row(orgId)
  const draft = r.draft ?? publishedAsDraft(r)
  return { draft: { ...draft, showTotal: draft.showTotal ?? (await publishedShowTotal(orgId)) }, pending: !!r.draft, fallbackName: r.name_fr }
}

async function writeDraft(orgId: string, draft: Draft | null) {
  const { error } = await getDb().from('organizations').update({ draft, draft_updated_at: draft ? new Date().toISOString() : null }).eq('id', orgId)
  if (error) throw error
  forgetIdentity()
}

/** Langues : une ou deux, sans doublon, la première est la principale. */
export function validateLocales(v: unknown): Locale[] | null {
  if (!Array.isArray(v)) return null
  const out = [...new Set(v.filter(isLocale))] as Locale[]
  return out.length && out.length === v.length && out.length <= 2 ? out : null
}

/** Textes envoyés par l'atelier : champs connus, nettoyés, bornés. Erreur : clé de messages/*.json (traduite par la route). */
export function validateTexts(v: unknown): { ok: true; texts: StoredTexts } | { ok: false; error: AppError } {
  if (!v || typeof v !== 'object') return { ok: false, error: err('textesInvalides') }
  const texts: StoredTexts = {}
  for (const [l, fields] of Object.entries(v as Record<string, unknown>)) {
    if (!isLocale(l) || !fields || typeof fields !== 'object') return { ok: false, error: err('langueInconnue') }
    const out: Partial<Record<TextField, string>> = {}
    for (const f of TEXT_FIELDS) {
      const raw = (fields as Record<string, unknown>)[f]
      if (raw == null || raw === '') continue
      if (typeof raw !== 'string') return { ok: false, error: err('texteInvalide') }
      const s = raw.replace(/\r\n/g, '\n').trim()
      if (s.length > TEXT_MAX[f]) return { ok: false, error: err('texteLong', { max: TEXT_MAX[f] }) }
      if (s) out[f] = s
    }
    texts[l] = out
  }
  return { ok: true, texts }
}

/** Enregistre langues et textes du brouillon (le reste du brouillon est gardé). */
export async function saveDraft(orgId: string, patch: { locales?: Locale[]; texts?: StoredTexts; showTotal?: boolean }): Promise<Draft> {
  const { draft } = await loadDraft(orgId)
  const next: Draft = {
    ...draft,
    ...(patch.locales ? { locales: patch.locales } : {}),
    ...(patch.texts ? { texts: { ...draft.texts, ...patch.texts } } : {}),
    ...(typeof patch.showTotal === 'boolean' ? { showTotal: patch.showTotal } : {}),
  }
  await writeDraft(orgId, next)
  return next
}

const removeFiles = async (orgId: string, paths: (string | null | undefined)[]) => {
  const mine = [...new Set(paths.filter((p): p is string => !!p && p.startsWith(`org/${orgId}/`)))]
  if (!mine.length) return
  const { error } = await getDb().storage.from(PHOTO_BUCKET).remove(mine)
  if (error) console.error('Fichiers non supprimés (sans gravité) :', error.message)
}

/** Remplace (ou retire, path = null) le logo ou l'icône du brouillon. L'image remplacée est effacée si elle n'est pas publiée. */
export async function setDraftImage(orgId: string, type: 'logo' | 'icon', path: string | null, size: [number, number] | null): Promise<void> {
  const r = await row(orgId)
  const draft = r.draft ?? publishedAsDraft(r)
  const key = type === 'logo' ? 'logo_path' : 'icon_path'
  const old = draft[key]
  const published = r[key]
  const next: Draft = { ...draft, [key]: path, [type === 'logo' ? 'logoSize' : 'iconSize']: size }
  await writeDraft(orgId, next)
  if (old !== published) await removeFiles(orgId, [old])
}

/** Publier : le brouillon devient la version du vrai vitrail. Les anciennes images qui ne servent plus sont effacées. */
export async function publishDraft(orgId: string): Promise<{ ok: boolean }> {
  const r = await row(orgId)
  if (!r.draft) return { ok: false }
  const d = r.draft
  const old = { logo: r.logo_path, icon: r.icon_path }
  const primary = d.locales[0]
  const name = d.texts[primary]?.name || r.name_fr
  const theme = { ...(r.theme ?? {}), logoSize: d.logoSize, iconSize: d.iconSize }
  const db = getDb()
  const { error } = await db
    .from('organizations')
    .update({ locales: d.locales, texts: d.texts, logo_path: d.logo_path, icon_path: d.icon_path, theme, name_fr: name, draft: null, draft_updated_at: null, published_at: new Date().toISOString() })
    .eq('id', orgId)
  if (error) throw error
  // L'atelier porte le même nom (en-tête de sa console)
  await db.from('organizations').update({ name_fr: name }).eq('practice_of', orgId)
  // Montant collecté : sur le vitrail permanent de l'organisme et sur celui de l'atelier
  if (typeof d.showTotal === 'boolean' && (await hasShowTotal())) {
    const { data: practice } = await db.from('organizations').select('id').eq('practice_of', orgId)
    const ids = [orgId, ...((practice ?? []) as { id: string }[]).map(p => p.id)]
    const res = await db.from('vitraux').update({ show_total: d.showTotal }).in('organization_id', ids).eq('kind', 'permanent')
    if (res.error) throw res.error
  }
  await removeFiles(orgId, [old.logo !== d.logo_path ? old.logo : null, old.icon !== d.icon_path ? old.icon : null])
  forgetTenantCache()
  forgetIdentity()
  return { ok: true }
}

/**
 * Réglages du grand écran, depuis la console (Diffuser › Écrans) : vitrail permanent de l'organisme et celui de son
 * atelier (même écran à l'essai). Les écrans ouverts les prennent à leur prochaine interrogation (quelques secondes).
 */
export async function setScreenSettings(orgId: string, value: ScreenSettings): Promise<{ ok: boolean }> {
  if (!(await hasScreenSettings())) return { ok: false }
  const db = getDb()
  const { data: practice } = await db.from('organizations').select('id').eq('practice_of', orgId)
  const ids = [orgId, ...((practice ?? []) as { id: string }[]).map(p => p.id)]
  const res = await db.from('vitraux').update({ screen_settings: value }).in('organization_id', ids).eq('kind', 'permanent')
  if (res.error) throw res.error
  forgetTenantCache()
  return { ok: true }
}

/**
 * Montant collecté, depuis la console (Réglages) : s'applique tout de suite au vitrail permanent de l'organisme et à
 * celui de l'atelier ; un brouillon en cours prend la même valeur, pour qu'une publication ne la défasse pas.
 */
export async function setShowTotal(orgId: string, value: boolean): Promise<{ ok: boolean }> {
  if (!(await hasShowTotal())) return { ok: false }
  const db = getDb()
  const { data: practice } = await db.from('organizations').select('id').eq('practice_of', orgId)
  const ids = [orgId, ...((practice ?? []) as { id: string }[]).map(p => p.id)]
  const res = await db.from('vitraux').update({ show_total: value }).in('organization_id', ids).eq('kind', 'permanent')
  if (res.error) throw res.error
  const r = await row(orgId)
  if (r.draft) await writeDraft(orgId, { ...r.draft, showTotal: value })
  forgetTenantCache()
  return { ok: true }
}

/** Abandonner le brouillon : l'atelier revient à la version publiée ; ses images non publiées sont effacées. */
export async function discardDraft(orgId: string): Promise<void> {
  const r = await row(orgId)
  const d = r.draft
  if (!d) return
  const unused = [d.logo_path !== r.logo_path ? d.logo_path : null, d.icon_path !== r.icon_path ? d.icon_path : null]
  await writeDraft(orgId, null)
  await removeFiles(orgId, unused)
}
