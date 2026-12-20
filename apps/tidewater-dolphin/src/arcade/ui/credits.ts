// Credits, as the interface lists them (07 Glass). The words are their owners': the host's
// notices (src/credits.ts: the dolphin's CC-BY attribution must stay within reach of every player,
// and Tidewater's MIT notice travels with its code), and whatever 06 Sound supplies for sounds,
// each with its kind (authentic, related, approximation). The interface's own entries are its
// typefaces and the provenance of its glass.

import type { Arcade } from '../index';
import { ADDITIONS_NOTICE, CREDITS_ATTRIBUTION, SEAPLANES_NOTICE, TIDEWATER_NOTICE } from '../../credits';
import type { CreditsData } from './cards/plain';

export function creditGroups(arcade: Arcade): CreditsData['groups'] {
  const groups: CreditsData['groups'] = [
    { title: 'The bay', rows: [{ what: 'Tidewater', who: TIDEWATER_NOTICE }] },
    { title: 'The dolphin', rows: [{ what: 'Realistic Dolphin', who: CREDITS_ATTRIBUTION }] },
    { title: 'At the float and in the water', rows: [{ what: 'Seaplanes', who: SEAPLANES_NOTICE }, { what: 'Scenery', who: ADDITIONS_NOTICE }] },
  ];
  // 06 Sound: arcade.audioCredits() → [{ what, who, kind }] (asked for in COORDINATION/REQUESTS.md)
  const audio = (arcade as unknown as { audioCredits?: () => { what: string; who: string; kind?: string }[] }).audioCredits;
  if (typeof audio === 'function') {
    try { const rows = audio(); if (rows.length) groups.push({ title: 'Sound', rows }); } catch { /* 06's list failed: leave it out */ }
  }
  groups.push({
    title: 'The interface',
    rows: [
      { what: 'Glass: Original Tidewater', who: 'After two of Lekan\'s own glass experiments, E5 and E7 (aero-twitter-glass-lab).' },
      { what: 'Glass: Astra and Enhanced', who: 'Lekan\'s Astra material: the GPT-6.3 Astra Twitter-style result in Zestier Breeze (lekandigital/zestier-breeze, 3b61c4a), ported to this game\'s renderer.' },
      { what: 'Typefaces', who: 'None is shipped with the game: it is set in what the computer has. Where they are installed it uses Inter (Rasmus Andersson), Fraunces (Undercase Type) and JetBrains Mono (JetBrains); otherwise the system\'s own sans, serif and monospace.' },
    ],
  });
  return groups;
}
