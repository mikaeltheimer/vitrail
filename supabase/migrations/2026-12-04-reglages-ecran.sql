-- Réglages du grand écran (/ecran, /screen), choisis dans la console (Diffuser › Écrans) : coin du code QR (bas à droite
-- ou bas à gauche, toute la composition passe alors en miroir), présentation du vitrail, montant, « pourquoi donner »
-- (Mika, 8 déc. 2026, après le Petit Salon du livre). Un réglage par vitrail : le permanent aujourd'hui.
-- Vide par défaut = l'écran d'avant (coin à droite, tout affiché). Lu par lib/screen-settings.ts, qui ignore toute clé inconnue.
-- Ajoute seulement ; se relance sans danger.
alter table public.vitraux add column if not exists screen_settings jsonb not null default '{}'::jsonb;
