// Small DOM helpers and the interface's line icons (07 Glass).

export type Child = Node | string | null | undefined | false;

/** an element with a class, attributes and children. `html` sets innerHTML (trusted strings only: our own SVG) */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', attrs: Record<string, string | number | boolean | null | undefined> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'html') el.innerHTML = String(v);
    else if (k === 'text') el.textContent = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) if (c) el.append(c);
  return el;
}

export const setText = (el: Element | null, t: string): void => { if (el && el.textContent !== t) el.textContent = t; };
export const setHtml = (el: Element | null, t: string): void => { if (el && el.innerHTML !== t) el.innerHTML = t; };
export const toggle = (el: Element | null, cls: string, on: boolean): void => { if (el && el.classList.contains(cls) !== on) el.classList.toggle(cls, on); };
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** a button that works with a pointer and with the keyboard, and never takes the game's keys with it */
export function button(cls: string, label: string, onPress: () => void, attrs: Record<string, string | number | boolean | null | undefined> = {}): HTMLButtonElement {
  const b = h('button', cls, { type: 'button', ...attrs });
  if (label) b.append(label);
  b.addEventListener('click', (e) => { e.stopPropagation(); onPress(); });
  return b;
}

// ------------------------------------------------------------------ line icons: 24 x 24, stroke only

const ICONS: Record<string, string> = {
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  gear: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17" r="2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 16.8v.2"/>',
  log: '<path d="M5 5.5A1.5 1.5 0 0 1 6.5 4H19v14H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19M9 8h6M9 11.5h4"/>',
  body: '<circle cx="12" cy="5.5" r="2.2"/><path d="M12 8v7M7 10.5l5-1.5 5 1.5M12 15l-3 5.5M12 15l3 5.5"/>',
  camera: '<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.2-2h6.6l1.2 2h2A1.5 1.5 0 0 1 20 8.5v9A1.5 1.5 0 0 1 18.500 19h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="13" r="3.2"/>',
  keyboard: '<rect x="3" y="6.5" width="18" height="11" rx="2"/><path d="M7 10h.01M10.3 10h.01M13.7 10h.01M17 10h.01M7 13.5h.01M17 13.5h.01M10 13.500h4"/>',
  sound: '<path d="M4 10v4h3l4 3.500v-11L7 10zM15 9.500a3.500 3.500 0 0 1 0 5M17.500 7a7 7 0 0 1 0 10"/>',
  mute: '<path d="M4 10v4h3l4 3.500v-11L7 10zM16 9.500l4 5M20 9.500l-4 5"/>',
  sun: '<circle cx="12" cy="12" r="3.600"/><path d="M12 3v2.200M12 18.800V21M3 12h2.200M18.800 12H21M5.600 5.600l1.600 1.600M16.800 16.800l1.600 1.600M5.600 18.400l1.600-1.600M16.800 7.200l1.600-1.600"/>',
  moon: '<path d="M19 14.500A7.500 7.500 0 0 1 9.500 5a7.500 7.500 0 1 0 9.500 9.500z"/>',
  play: '<path d="M8 5.500v13l11-6.500z"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  back: '<path d="M14.500 6L8.500 12l6 6"/>',
  next: '<path d="M9.500 6l6 6-6 6"/>',
  down: '<path d="M6 9.500l6 6 6-6"/>',
  export: '<path d="M12 15V4M8 8l4-4 4 4M5 14v4.500A1.500 1.500 0 0 0 6.500 20h11a1.500 1.500 0 0 0 1.500-1.500V14"/>',
  import: '<path d="M12 4v11M8 11l4 4 4-4M5 14v4.500A1.500 1.500 0 0 0 6.500 20h11a1.500 1.500 0 0 0 1.500-1.500V14"/>',
  finish: '<path d="M6 21V4M6 5h11l-2.500 3.500L17 12H6"/>',
  wave: '<path d="M3 10c2.200 0 2.200-2 4.500-2S9.800 10 12 10s2.200-2 4.500-2S18.800 10 21 10M3 15c2.200 0 2.200-2 4.500-2s2.300 2 4.500 2 2.200-2 4.500-2 2.300 2 4.500 2"/>',
  chart: '<path d="M4 18c2-6 4-9 6-9s2.500 4 4.500 4S18 8 20 6"/><path d="M4 20h16"/>',
  heart: '<path d="M12 19.500s-7-4.200-7-9.200A3.800 3.800 0 0 1 12 8a3.800 3.800 0 0 1 7 2.300c0 5-7 9.200-7 9.200z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500v.2"/>',
  arms: '<circle cx="12" cy="7" r="2.200"/><path d="M12 9.500V16M12 11L7.500 4.500M12 11l4.500-6.500M12 16l-2.500 5M12 16l2.500 5"/>',
};

export function icon(name: string, cls = ''): string {
  return `<svg class="ba-ico${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] ?? ICONS.info}</svg>`;
}

export const ICON_NAMES = Object.keys(ICONS);

/** trap Tab inside an open sheet or card, and give focus back where it was */
export function focusTrap(root: HTMLElement): { release(): void } {
  const prev = document.activeElement as HTMLElement | null;
  const items = (): HTMLElement[] => Array.from(root.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter((e) => e.offsetParent !== null);
  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Tab') return;
    const list = items();
    if (!list.length) return;
    const first = list[0], last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  root.addEventListener('keydown', onKey);
  return { release() { root.removeEventListener('keydown', onKey); if (prev && document.contains(prev)) prev.focus({ preventScroll: true }); } };
}

/** the player asked the system for less movement */
export const reducedMotion = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
