import { check, done } from './helpers'
import { DONOR_SHARE_CHANNEL, donorSharePath, shareTargets } from '../lib/share'
import { cleanChannel } from '../lib/validate'
import fr from '../messages/fr.json'
import en from '../messages/en.json'

// Partage après le don : lien sans jeton ni code propre au donateur, provenance fixe acceptée par « D'où viennent les dons ».
const id = '3f2b8c1e-0000-4000-8000-000000000001'

check('provenance acceptée telle quelle', cleanChannel(DONOR_SHARE_CHANNEL) === DONOR_SHARE_CHANNEL)
check('donateur nommé : le lien ouvre son fragment', donorSharePath({ donorId: id, named: true, locale: 'fr' }) === `/vitrail?d=${id}&src=partage-donateur&lang=fr`)
check('donateur anonyme : le vitrail seul, sans identifiant', donorSharePath({ donorId: id, named: false, locale: 'en' }) === '/vitrail?src=partage-donateur&lang=en')
check('jamais de jeton ni de /m/', !/\/m\/|token|[?&]t=/.test(donorSharePath({ donorId: id, named: true, locale: 'fr' })))
check('libellé de la ligne dans la console (fr, en)', !!fr.console.diffuser.canal[DONOR_SHARE_CHANNEL] && !!en.console.diffuser.canal[DONOR_SHARE_CHANNEL])
check('message : la communauté qui soutient l’organisme (sans « de », sans article)', fr.partageDon.message.includes('la communauté qui soutient {org}') && en.partageDon.message.includes('community supporting {org}'))
check('anglais : pas de « window » (glossaire)', !JSON.stringify(en.partageDon).toLowerCase().includes('window'))
{
  const url = 'https://ecole.donivers.com/vitrail?src=partage-donateur&lang=fr'
  const t = shareTargets({ url, text: 'J’ai pris ma place : École d’art. Il manque la tienne :', title: 'École d’art' })
  check('ordinateur : Facebook, LinkedIn, X, courriel (pas d’Instagram)', t.map(x => x.key).join(',') === 'facebook,linkedin,x,courriel')
  check('chaque lien porte l’adresse encodée', t.every(x => x.href.includes(encodeURIComponent(url))))
  check('courriel : objet et texte encodés', t[3].href.startsWith('mailto:?subject=') && !t[3].href.includes(' '))
}
done()
