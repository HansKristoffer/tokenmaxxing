/** What the sound of anything that drives is made of, for `sound.ts` and `bike-sound.ts`. */

/** What there is to hear of one this frame. */
export interface Heard {
  /** Tiles a second. */
  speed: number;
  /** My own foot, -1 to 1; null for somebody else's, which nobody tells. */
  gas: number | null;
  braking: boolean;
  sliding: boolean;
  /** 0 to 1, by how far off it is. */
  loud: number;
}

/** One going, for as long as somebody drives it near enough to hear. */
export interface Voice {
  set(now: Heard): void;
  stop(): void;
}

let hiss: AudioBuffer | null = null;

/** A second of noise, round and round. */
export function noise(c: BaseAudioContext): AudioBufferSourceNode {
  if (!hiss) {
    hiss = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource();
  src.buffer = hiss;
  src.loop = true;
  return src;
}

export function filter(
  c: BaseAudioContext,
  type: BiquadFilterType,
  hz: number,
  q = 0.7,
  db = 0,
): BiquadFilterNode {
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = hz;
  f.Q.value = q;
  f.gain.value = db;
  return f;
}

/** Shut until something opens it. */
export function valve(c: BaseAudioContext): GainNode {
  const g = c.createGain();
  g.gain.value = 0;
  return g;
}

/** Each into the next, and the last into `to`. */
export function chain(to: AudioNode, ...nodes: AudioNode[]): void {
  nodes.reduceRight((next, node) => {
    node.connect(next);
    return node;
  }, to);
}
