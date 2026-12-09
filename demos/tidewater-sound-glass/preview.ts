import { mountGlass } from './glass/preview';

type Library = 'synth' | 'ambient';
type Clip = { file: string; title: string; detail: string; aircraft?: string };

const recordings: Clip[] = [
  { file: 'surf_crash.ogg', title: 'Breaking surf', detail: 'Wave crashes on the beach' },
  { file: 'under_reef.ogg', title: 'Under the reef', detail: 'Hydrophone recording of a cove' },
  { file: 'whale_song.ogg', title: 'Humpback song', detail: 'Whale calls below the surface' },
  { file: 'swim.ogg', title: 'Swim stroke', detail: 'Surface swimming' },
  { file: 'gull.ogg', title: 'Gull call', detail: 'Seabird ambience' },
];

const aircraftNames: Record<string, string> = { m33: 'Macchi M.33', s6b: 'Supermarine S.6B', mc72: 'Macchi-Castoldi M.C.72' };
const descriptions: Record<Library, string> = {
  synth: 'Synthesized engine and propeller layers from Prompt 06.',
  ambient: 'Field recordings from the original Tidewater sound bank.',
};

const themeButtons = document.querySelectorAll<HTMLButtonElement>('[data-theme]');
const setTheme = (theme: string): void => {
  document.documentElement.dataset.baTheme = theme;
  for (const button of themeButtons) button.setAttribute('aria-pressed', String(button.dataset.theme === theme));
};
for (const button of themeButtons) button.addEventListener('click', () => setTheme(button.dataset.theme!));
mountGlass(document.querySelector<HTMLElement>('#glass-preview')!);

const libraryButtons = document.querySelectorAll<HTMLButtonElement>('[data-library]');
const aircraft = document.querySelector<HTMLSelectElement>('#aircraft')!;
const aircraftField = document.querySelector<HTMLElement>('#aircraft-field')!;
const clipList = document.querySelector<HTMLUListElement>('#clips')!;
const status = document.querySelector<HTMLElement>('#sound-status')!;
const description = document.querySelector<HTMLElement>('#sound-description')!;
const player = document.querySelector<HTMLElement>('#player')!;
const playerLabel = document.querySelector<HTMLElement>('#player-label')!;
const audio = document.querySelector<HTMLAudioElement>('#audio')!;
const credits = document.querySelector<HTMLElement>('#ambient-credits')!;

let library: Library = 'synth';
let samples: Clip[] = [];
let loadMessage = 'Loading engine samples…';
let selected: Clip | null = null;
let selectedButton: HTMLButtonElement | null = null;

function refreshPlayback(): void {
  if (selectedButton) selectedButton.toggleAttribute('data-playing', !audio.paused);
}

function play(): void {
  const clip = selected;
  void audio.play().then(() => {
    if (clip === selected) status.textContent = '';
  }).catch((error: DOMException) => {
    if (clip === selected && error.name !== 'AbortError') status.textContent = 'Playback is unavailable for this clip in this browser.';
  });
}

function choose(clip: Clip, button: HTMLButtonElement): void {
  if (selected === clip) {
    if (audio.paused) play();
    else audio.pause();
    return;
  }
  audio.pause();
  selectedButton?.removeAttribute('data-selected');
  selectedButton?.removeAttribute('data-playing');
  selected = clip;
  selectedButton = button;
  button.setAttribute('data-selected', '');
  const codec = library === 'synth' ? 'opus' : 'vorbis';
  const playable = audio.canPlayType(`audio/ogg; codecs="${codec}"`) ? clip.file : clip.file.replace(/\.ogg$/, '.mp3');
  audio.src = `${import.meta.env.BASE_URL}sound/${library}/${playable}`;
  playerLabel.textContent = clip.title;
  player.hidden = false;
  play();
}

function displayClips(): void {
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  selected = null;
  selectedButton = null;
  player.hidden = true;
  clipList.replaceChildren();
  const clips = library === 'ambient' ? recordings : samples.filter((clip) => clip.aircraft === aircraft.value);
  status.textContent = library === 'synth' && !samples.length ? loadMessage : '';
  for (const clip of clips) {
    const row = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'preview-track';
    const icon = document.createElement('span');
    icon.className = 'preview-track-icon';
    icon.setAttribute('aria-hidden', 'true');
    const copy = document.createElement('span');
    const title = document.createElement('span');
    title.className = 'preview-track-name';
    title.textContent = clip.title;
    const detail = document.createElement('span');
    detail.className = 'preview-track-detail';
    detail.textContent = clip.detail;
    copy.append(title, detail);
    button.append(icon, copy);
    button.addEventListener('click', () => choose(clip, button));
    row.append(button);
    clipList.append(row);
  }
}

function setLibrary(next: Library): void {
  library = next;
  for (const button of libraryButtons) button.setAttribute('aria-pressed', String(button.dataset.library === library));
  aircraftField.hidden = library !== 'synth' || !samples.length;
  credits.hidden = library !== 'ambient';
  description.textContent = descriptions[library];
  displayClips();
}

for (const event of ['playing', 'pause', 'ended']) audio.addEventListener(event, refreshPlayback);
for (const button of libraryButtons) button.addEventListener('click', () => setLibrary(button.dataset.library as Library));
aircraft.addEventListener('change', displayClips);
setLibrary('synth');

try {
  const response = await fetch(`${import.meta.env.BASE_URL}sound/synth/catalog.json`);
  if (!response.ok) throw new Error('Engine manifest unavailable');
  samples = await response.json() as Clip[];
  const aircraftKeys = new Set(samples.flatMap(({ aircraft: id }) => id ? [id] : []));
  for (const id of aircraftKeys) aircraft.add(new Option(aircraftNames[id] ?? id, id));
  loadMessage = 'No engine samples have rendered yet.';
} catch {
  loadMessage = 'The engine samples are still being prepared. Existing ambience is available.';
}
if (library === 'synth') setLibrary('synth');
