// Keys the interface itself gives the game (07 Glass).
//
// Every key the player presses goes to Astra's frame first: host.ts moves a key that arrives in the page's own
// document into the frame, whoever sent it (a person, or a playtest pressing keys in the page). What the interface
// then gives the game — a key passed on during play, or a key pressed for the player by a control on the screen —
// is dispatched in the page's document as well, and must not be moved into the frame again. Those events are
// remembered here, by identity.

const own = new WeakSet<Event>();

/** is this event one the interface itself gave the game */
export const isOwn = (e: Event): boolean => own.has(e);

/** a key for the game, in the page's own document, where the game listens (the window hears it as it bubbles) */
export function giveKey(type: 'keydown' | 'keyup', code: string, key?: string, more: { repeat?: boolean; shiftKey?: boolean } = {}): void {
  const k = key ?? (code === 'Space' ? ' ' : code.startsWith('Key') ? code.slice(3).toLowerCase() : code);
  const e = new KeyboardEvent(type, { key: k, code, repeat: !!more.repeat, shiftKey: !!more.shiftKey, bubbles: true, cancelable: true });
  own.add(e);
  document.body.dispatchEvent(e);
}
