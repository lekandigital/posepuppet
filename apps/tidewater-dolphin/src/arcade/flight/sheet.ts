// The flight controls sheet (18 Flight): everything about the conventional controls that a player
// can change, in one place: the simulation preset, the control profile, the mouse, the
// Instructor's switches, the camera, and every key. Opened with K (rebindable) while aboard.
//
// It lives here until 07 Glass rehouses it (the contract gives the interface to Glass; this is the
// flight layer's own settings surface, kept to one file with no dependencies so that moving it is a
// matter of calling `buildSheet` from somewhere else, or reading `FlightSettings` and drawing it
// differently). Light and dark both, from the system's colour scheme; plain controls, so Safari and
// a keyboard work. It stands above the game's own rail and prompt (which are at 40 to 60) and under
// its full-page layers (1000 and up): at 40 the rail and the prompt pill were drawn across it.

import { ACTIONS, BINDINGS, UNAVAILABLE, PROFILE_NAMES, defaultSettings, type Action, type FlightSettings, type Profile } from './controls';

const CSS = `
.fly-sheet{--bg:rgba(250,250,247,.96);--fg:#1b2a33;--dim:#5a6b75;--line:rgba(27,42,51,.16);--acc:#0b6b8a;--chip:rgba(27,42,51,.07);
  position:fixed;right:16px;top:16px;bottom:16px;width:min(430px,calc(100vw - 32px));z-index:800;display:none;flex-direction:column;
  background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:14px;box-shadow:0 18px 60px rgba(0,0,0,.35);
  font:13px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}
@media (prefers-color-scheme:dark){.fly-sheet{--bg:rgba(18,26,32,.94);--fg:#e8eef1;--dim:#9db0ba;--line:rgba(232,238,241,.18);--acc:#6fd0ee;--chip:rgba(232,238,241,.09)}}
.fly-sheet.open{display:flex}
.fly-sheet header{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--line)}
.fly-sheet header h2{margin:0;font-size:15px;font-weight:650;flex:1}
.fly-sheet button{font:inherit;color:var(--fg);background:var(--chip);border:1px solid var(--line);border-radius:8px;padding:4px 10px;cursor:pointer}
.fly-sheet button:hover{border-color:var(--acc)}
.fly-sheet button:focus-visible,.fly-sheet input:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.fly-sheet .body{overflow:auto;padding:4px 14px 16px;overscroll-behavior:contain}
.fly-sheet h3{margin:16px 0 6px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--dim);font-weight:650}
.fly-sheet .row{display:flex;align-items:center;gap:10px;padding:5px 0}
.fly-sheet .row>label{flex:1}
.fly-sheet .row small,.fly-sheet p.note{display:block;color:var(--dim);font-size:11.5px;margin:0}
.fly-sheet .seg{display:flex;gap:6px;flex-wrap:wrap}
.fly-sheet .seg button[aria-pressed=true]{background:var(--acc);border-color:var(--acc);color:var(--bg)}
.fly-sheet input[type=range]{width:150px;accent-color:var(--acc)}
.fly-sheet input[type=checkbox]{width:16px;height:16px;accent-color:var(--acc)}
.fly-sheet output{width:38px;text-align:right;font-variant-numeric:tabular-nums;color:var(--dim)}
.fly-sheet table{width:100%;border-collapse:collapse}
.fly-sheet td{padding:4px 0;border-top:1px solid var(--line);vertical-align:top}
.fly-sheet td.k{text-align:right;white-space:nowrap}
.fly-sheet kbd{font:11.5px ui-monospace,Menlo,monospace;background:var(--chip);border:1px solid var(--line);border-radius:5px;padding:1px 6px;margin-left:4px}
.fly-sheet .from{color:var(--dim);font-size:10.5px}
.fly-sheet .listening kbd{border-color:var(--acc);color:var(--acc)}
`;

/** a KeyboardEvent.code as a person reads it */
export function keyName(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const m: Record<string, string> = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Mouse0: 'left button', Mouse1: 'middle button', Mouse2: 'right button', ShiftLeft: 'Shift', ShiftRight: 'right Shift', ControlLeft: 'Ctrl', Space: 'Space' };
  return m[code] ?? code;
}

const FROM: Record<string, string> = { official: 'War Thunder (official)', community: 'War Thunder (current key maps)', common: 'War Thunder (as players know it; unverified)', tidewater: 'Tidewater\'s own' };

export interface Sheet { open(): void; close(): void; toggle(): void; readonly isOpen: boolean; refresh(): void; dispose(): void }

export function buildSheet(settings: FlightSettings, onChange: () => void, doc: Document = document): Sheet {
  const style = doc.createElement('style'); style.textContent = CSS; doc.head.appendChild(style);
  const root = doc.createElement('section');
  root.className = 'fly-sheet'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Flight controls');
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = ''): HTMLElementTagNameMap[K] => { const e = doc.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const head = el('header'); const title = el('h2', 'Flight controls'); const shut = el('button', 'Close'); head.append(title, shut);
  const body = el('div', '', 'body');
  root.append(head, body);
  doc.body.appendChild(root);
  let listening: Action | null = null;
  let isOpen = false;

  const seg = <T extends string>(parent: HTMLElement, options: [T, string][], get: () => T, set: (v: T) => void): void => {
    const box = el('div', '', 'seg');
    for (const [v, label] of options) {
      const b = el('button', label); b.type = 'button';
      b.setAttribute('aria-pressed', String(get() === v));
      b.onclick = () => { set(v); onChange(); render(); };
      box.appendChild(b);
    }
    parent.appendChild(box);
  };
  const range = (parent: HTMLElement, label: string, note: string, min: number, max: number, step: number, get: () => number, set: (v: number) => void, fmt = (v: number): string => v.toFixed(2)): void => {
    const row = el('div', '', 'row'); const l = el('label'); l.append(label); if (note) l.appendChild(el('small', note));
    const i = el('input'); i.type = 'range'; i.min = String(min); i.max = String(max); i.step = String(step); i.value = String(get());
    const o = el('output', fmt(get()));
    i.oninput = () => { set(Number(i.value)); o.textContent = fmt(Number(i.value)); onChange(); };
    i.setAttribute('aria-label', label);
    row.append(l, i, o); parent.appendChild(row);
  };
  const check = (parent: HTMLElement, label: string, note: string, get: () => boolean, set: (v: boolean) => void): void => {
    const row = el('div', '', 'row'); const l = el('label'); const i = el('input'); i.type = 'checkbox'; i.checked = get();
    i.onchange = () => { set(i.checked); onChange(); render(); };
    const id = 'fly-' + label.replace(/\W+/g, '-').toLowerCase(); i.id = id; l.htmlFor = id;
    l.append(label); if (note) l.appendChild(el('small', note));
    row.append(l, i); parent.appendChild(row);
  };

  function render(): void {
    const S = settings, top = body.scrollTop;
    body.textContent = '';
    const classic = S.scheme === 'classic';
    body.appendChild(el('h3', 'How she flies'));
    seg(body, [['arcade', 'Arcade'], ['realistic', 'Realistic']], () => S.preset, (v) => { S.preset = v; });
    body.appendChild(el('p', S.preset === 'arcade' ? 'More engine, quicker controls, a wing that does not let go: she cannot be spun.' : 'The aircraft as her figures make her: she stalls, can drop a wing, and bleeds speed in a hard turn.', 'note'));
    body.appendChild(el('h3', 'How you fly'));
    seg(body, (Object.keys(PROFILE_NAMES) as Profile[]).map((p) => [p, PROFILE_NAMES[p]] as [Profile, string]), () => S.profile, (v) => { S.profile = v; S.scheme = 'wt'; });
    body.appendChild(el('p', S.profile === 'mouseAim' ? 'The ring is where you want to go; the Instructor flies her there. Keys held take over their own axis.' : S.profile === 'direct' ? 'Keys or a pad move the stick and the rudder themselves.' : 'The mouse is the stick: move it and hold it there.', 'note'));
    check(body, 'Use the old keys instead', 'A D W S for the stick, E Q for the throttle, Shift for full power: exactly as before, with no Mouse Aim', () => classic, (v) => { S.scheme = v ? 'classic' : 'wt'; });
    check(body, 'My body may take her', 'On: when a body is in view and the mouse and keys are idle, the body flies. Off: it never does', () => S.bodyFlies, (v) => { S.bodyFlies = v; });
    check(body, 'My body flies the same aircraft', 'On: Arcade or Realistic, stalls and damage apply to a body-flown flight too. Off: by body she flies exactly as she did before any of this', () => S.bodyModel === 'rigid', (v) => { S.bodyModel = v ? 'rigid' : 'classic'; });
    body.appendChild(el('p', 'Your body\'s own controls (lean, arms out, dip) are the same whichever of these is chosen.', 'note'));

    body.appendChild(el('h3', 'Mouse'));
    range(body, 'Sensitivity', '', 0.2, 3, 0.05, () => S.sensitivity, (v) => { S.sensitivity = v; });
    check(body, 'Invert up and down', '', () => S.invertY, (v) => { S.invertY = v; });
    range(body, 'Response curve', '1 is straight; more makes a fast hand count for more', 0.6, 2, 0.05, () => S.curve, (v) => { S.curve = v; });
    range(body, 'Smoothing', 'seconds', 0, 0.1, 0.005, () => S.smoothing, (v) => { S.smoothing = v; }, (v) => v.toFixed(3));
    range(body, 'Free look sensitivity', '', 0.2, 3, 0.05, () => S.lookSensitivity, (v) => { S.lookSensitivity = v; });
    if (S.profile === 'mouseJoystick') {
      range(body, 'Stick travel', 'mouse joystick: how far the stick moves for the same hand', 0.2, 3, 0.05, () => S.stickSensitivity, (v) => { S.stickSensitivity = v; });
      range(body, 'Stick comes back to centre', 'per second; 0 leaves it where your hand left it', 0, 3, 0.1, () => S.stickCentre, (v) => { S.stickCentre = v; }, (v) => v.toFixed(1));
    }

    body.appendChild(el('h3', 'The Instructor'));
    check(body, 'Keeps her out of the sea and the ground', 'Limits bank near the surface, pulls out of a dive that would not clear, and lets her down gently to alight', () => S.groundAssist, (v) => { S.groundAssist = v; });
    check(body, 'Keeps her from the stall and a spin', '', () => S.spinGuard, (v) => { S.spinGuard = v; });
    check(body, 'Guards direct controls too', 'Off: your stick is the elevator and nothing holds it back', () => S.directGuard, (v) => { S.directGuard = v; });

    body.appendChild(el('h3', 'Camera'));
    range(body, 'Shake', 'Engine, buffet near the stall, a firm arrival', 0, 2, 0.05, () => S.shake, (v) => { S.shake = v; });
    range(body, 'Camera distance', 'wing spans behind her; smaller is closer', 1.1, 3, 0.05, () => S.camDistance, (v) => { S.camDistance = v; }, (v) => v.toFixed(2));
    range(body, 'Horizon follows her bank', '0 keeps it level', 0, 0.35, 0.01, () => S.horizonRoll, (v) => { S.horizonRoll = v; });
    range(body, 'Wider view at speed', 'degrees, toward her top speed', 0, 8, 0.5, () => S.speedFov, (v) => { S.speedFov = v; }, (v) => v.toFixed(1));
    check(body, 'Cockpit view banks with her', 'Off: the horizon stays level, as it does when a body flies', () => S.cockpitRoll, (v) => { S.cockpitRoll = v; });
    check(body, 'Gamepad', 'Left stick is the stick, right stick the rudder, triggers the throttle', () => S.gamepad, (v) => { S.gamepad = v; });
    if (S.gamepad) {
      range(body, 'Gamepad dead zone', '', 0, 0.4, 0.01, () => S.deadzone, (v) => { S.deadzone = v; });
      range(body, 'Gamepad curve', '1 is straight; more makes small movements finer', 1, 3, 0.1, () => S.padCurve, (v) => { S.padCurve = v; }, (v) => v.toFixed(1));
    }

    body.appendChild(el('h3', 'Keys'));
    const table = el('table');
    for (const a of ACTIONS) {
      const tr = el('tr'); if (listening === a) tr.className = 'listening';
      const name = el('td'); name.append(BINDINGS[a].label); name.appendChild(el('div', FROM[BINDINGS[a].from], 'from'));
      const keys = el('td', '', 'k');
      if (listening === a) keys.appendChild(el('kbd', 'press a key…'));
      else for (const c of S.bindings[a]) keys.appendChild(el('kbd', keyName(c)));
      const act = el('td', '', 'k'); const b = el('button', listening === a ? 'Cancel' : 'Change'); b.type = 'button';
      b.onclick = () => { listening = listening === a ? null : a; render(); };
      act.appendChild(b);
      tr.append(name, keys, act); table.appendChild(tr);
    }
    body.appendChild(table);
    body.appendChild(el('p', 'Not on these aircraft: ' + UNAVAILABLE.map((u) => `${u.label} (${u.key}): ${u.why}`).join(' · '), 'note'));
    const reset = el('button', 'Put every key back'); reset.type = 'button'; reset.style.marginTop = '10px';
    reset.onclick = () => { S.bindings = defaultSettings().bindings; listening = null; onChange(); render(); };
    body.appendChild(reset);
    body.scrollTop = top;
  }

  // while a key is being chosen, the next key (or mouse button on the sheet) is the binding, and the game does not see it
  const onKey = (e: KeyboardEvent): void => {
    if (!isOpen) return;
    if (listening) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.code !== 'Escape') { settings.bindings[listening] = [e.code]; onChange(); }
      listening = null; render();
    } else if (e.code === 'Escape') { e.stopImmediatePropagation(); api.close(); }
  };
  const onMouse = (e: MouseEvent): void => {
    if (!isOpen || !listening || !(e.target instanceof Node) || !root.contains(e.target) || (e.target as HTMLElement).tagName === 'BUTTON') return;
    e.preventDefault();
    settings.bindings[listening] = ['Mouse' + e.button]; listening = null; onChange(); render();
  };
  window.addEventListener('keydown', onKey, true);
  root.addEventListener('mousedown', onMouse);
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  shut.onclick = () => api.close();

  const api: Sheet = {
    get isOpen() { return isOpen; },
    open() { isOpen = true; listening = null; render(); root.classList.add('open'); shut.focus(); },
    close() { isOpen = false; listening = null; root.classList.remove('open'); },
    toggle() { if (isOpen) api.close(); else api.open(); },
    refresh() { if (isOpen) render(); },
    dispose() { window.removeEventListener('keydown', onKey, true); root.remove(); style.remove(); },
  };
  return api;
}
