/**
 * Tiny Web Audio player for the universal UI SFX set. Decodes each clip once and
 * plays it through a per-sound gain node so playback is low-latency and overlaps
 * cleanly. Files live in /public/sounds and are served from the site root.
 */

const FILES = {
  "click-down": "/sounds/click-down.wav",
  "click-up": "/sounds/click-up.wav",
  "key-down": "/sounds/key-down.wav",
  "mouse-move": "/sounds/mouse-move.wav",
  "input-focus": "/sounds/input-focus.wav",
  hover: "/sounds/hover.wav",
  blur: "/sounds/blur.wav",
} as const;

export type SoundId = keyof typeof FILES;

// Default gain per sound (linear), following the kit's suggested dB levels.
const GAIN: Record<SoundId, number> = {
  "click-down": 0.38,
  "click-up": 0.38,
  "key-down": 0.18,
  "mouse-move": 0.05,
  "input-focus": 0.22,
  hover: 0.16,
  blur: 0.18,
};

let ctx: AudioContext | null = null;
const buffers = new Map<SoundId, AudioBuffer>();
const lastPlayed = new Map<SoundId, number>();

function getContext(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  return ctx;
}

async function loadOne(id: SoundId): Promise<void> {
  if (buffers.has(id)) return;
  const response = await fetch(FILES[id]);
  const data = await response.arrayBuffer();
  const buffer = await getContext().decodeAudioData(data);
  buffers.set(id, buffer);
}

/** Preload + decode every clip. Safe to call before any user gesture. */
export function preloadSounds(): void {
  for (const id of Object.keys(FILES) as SoundId[]) {
    loadOne(id).catch((error) => console.error(`sound "${id}" failed to load`, error));
  }
}

// Browsers block audio until a user gesture; resume the context on the first one.
let unlocked = false;
export function unlockAudio(): void {
  if (unlocked) return;
  unlocked = true;
  getContext().resume().catch(() => {});
}

/**
 * Play a sound. `throttleMs` drops repeat plays within the window (handy for
 * high-frequency events like mouse-move / hover). `volume` scales the default.
 */
export function playSound(id: SoundId, { throttleMs = 0, volume = 1 } = {}): void {
  const buffer = buffers.get(id);
  if (!buffer) return;

  const now = performance.now();
  if (throttleMs > 0 && now - (lastPlayed.get(id) ?? -Infinity) < throttleMs) return;
  lastPlayed.set(id, now);

  const audio = getContext();
  if (audio.state === "suspended") audio.resume().catch(() => {});

  const gain = audio.createGain();
  gain.gain.value = GAIN[id] * volume;
  const src = audio.createBufferSource();
  src.buffer = buffer;
  src.connect(gain).connect(audio.destination);
  src.start();
}
