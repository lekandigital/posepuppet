# Narration masters and historical sets

**2026-12-23 · David**. The six VoxCPM2 masters in `voxcpm2/` are authoritative again.
The manifest builder verifies each original Git blob before copying it unchanged to the public bank.
The game serves only those copies. The archive stays outside the distribution. The public name is David,
the set ID is `voxcpm2` and the voice ID is `voxcpm2-r64-step60-ref02`. Check rights before redistribution.

The superseded ElevenLabs David from `ef005dc5` is preserved in `elevenlabs-david/`.
Its original manifest records are in `elevenlabs-david.json`. The earlier eighteen entries in
`records.json` remain untouched. See section 18 of the Sound notes for the superseding decision and evidence.

## Historical note from 2026-12-22, superseded


On 2026-12-22 Lekan decided that one voice reads all of the game's narration and that a player has no choice of
narrator. The three sets that were selectable between 2026-12-20 and 2026-12-22 were moved here from
`public/audio/arcade/voice/` in one commit, byte for byte, so that nothing was deleted.

**The game loads none of this.** Nothing imports or fetches a file under `archive/`; it is outside `public/`, so a
production build does not contain it; `test/arcade/audio/narration.ts` checks that the folder the game serves
narration from holds only the narrator's six files and that the sound's running code names no other narrator.

| Folder | What it was | Its sound ids, as they were |
|---|---|---|
| `george/` | the first narrator: ElevenLabs stock voice "George" | `voice.<cue>` at `voice/<cue>.ogg` |
| `naturalist/` | the second narrator of 2026-12-21: ElevenLabs stock voice "Lily" | `voice.naturalist.<cue>` at `voice/naturalist/<cue>.ogg` |
| `voxcpm2/` | a set another session added and made the default in `abf4ba0` (2026-12-22), generated locally with VoxCPM2 | `voice.voxcpm2.<cue>` at `voice/voxcpm2/<cue>.ogg` |

`records.json` holds the eighteen manifest records exactly as they stood at `f7f02b0` (source, licence, settings,
the words a recogniser heard). `make/` holds the two tools that only made sense with a choice of narrator
(`voxcpm2.py`, `narrator-persistence.mjs`); neither is run by anything.

**About `voxcpm2/`:** the 06 session that wrote this note did not verify, measure or hand off that set. Its
recordings were made by a model fine-tuned on recordings of a real broadcaster (section 14 of
`docs/arcade/06-sound.md` says how that was established). It is kept here only because Lekan asked that nothing be
deleted; whether it stays in the repository at all is his decision.

The takes that were auditioned and never shipped are not in Git: they are beside the listening page in
`listen/candidates/` on the machine they were made on.
