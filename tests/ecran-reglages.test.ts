import { check, done } from './helpers'
import { DEFAULT_SCREEN, normalizeScreen, parseScreen } from '../lib/screen'

// Réglages du grand écran (8 déc. 2026) : la base vide (migration neuve) redonne l'écran d'avant, rien d'inconnu ne passe.
check('base vide : l’écran d’avant (coin à droite, tout affiché)', JSON.stringify(normalizeScreen({})) === JSON.stringify(DEFAULT_SCREEN))
check('rien du tout : l’écran d’avant', JSON.stringify(normalizeScreen(null)) === JSON.stringify(DEFAULT_SCREEN))
check('coin à gauche gardé', normalizeScreen({ corner: 'left' }).corner === 'left')
check('coin inconnu : à droite', normalizeScreen({ corner: 'haut' }).corner === 'right')
check('réglage partiel : le reste par défaut', (() => { const s = normalizeScreen({ pourquoi: false }); return !s.pourquoi && s.presentation && s.montant })())
check('valeur mal typée : par défaut', normalizeScreen({ presentation: 'non' }).presentation === true)
check('console : réglages complets acceptés', JSON.stringify(parseScreen({ corner: 'left', presentation: false, montant: false, pourquoi: true })) === JSON.stringify({ corner: 'left', presentation: false, montant: false, pourquoi: true }))
check('console : clé en trop ignorée', !('x' in (parseScreen({ corner: 'right', presentation: true, montant: true, pourquoi: true, x: 1 }) ?? { x: 1 })))
check('console : coin inconnu refusé', parseScreen({ corner: 'centre', presentation: true, montant: true, pourquoi: true }) === null)
check('console : réglage manquant refusé', parseScreen({ corner: 'left', presentation: true, montant: true }) === null)
done()
