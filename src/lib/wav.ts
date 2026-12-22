/**
 * 16 kHz mono 16-bit PCM WAV: the one audio format Azure's short-audio REST endpoint takes
 * that every browser can make (iOS Safari records audio/mp4, which Azure does not accept, so
 * the app captures raw samples with WebAudio and writes the WAV itself). Pure, no browser APIs.
 */

export const WAV_RATE = 16000;
const HEADER = 44;

/** Average-downsample (box filter) from `inRate` to 16 kHz. */
export function downsampleTo16k(samples: Float32Array, inRate: number): Float32Array {
  if (!(inRate > 0)) throw new Error("Bad sample rate.");
  if (inRate <= WAV_RATE) return samples;
  const ratio = inRate / WAV_RATE;
  const length = Math.floor(samples.length / ratio);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const from = Math.floor(i * ratio);
    const to = Math.min(samples.length, Math.max(from + 1, Math.floor((i + 1) * ratio)));
    let sum = 0;
    for (let j = from; j < to; j++) sum += samples[j];
    out[i] = sum / (to - from);
  }
  return out;
}

/** Canonical 44-byte-header WAV from 16 kHz samples in [-1, 1]. */
export function encodeWav16(samples: Float32Array): Uint8Array {
  const dataBytes = samples.length * 2;
  const out = new Uint8Array(HEADER + dataBytes);
  const view = new DataView(out.buffer);
  const tag = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  tag(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, WAV_RATE, true);
  view.setUint32(28, WAV_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, dataBytes, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(HEADER + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return out;
}

/** Seconds of audio in a WAV we made, or null when it is anything else (the server accepts nothing else). */
export function wavSeconds(bytes: Uint8Array): number | null {
  if (bytes.length <= HEADER) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = (offset: number) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  if (text(0) !== "RIFF" || text(8) !== "WAVE" || text(12) !== "fmt " || text(36) !== "data") return null;
  if (view.getUint32(16, true) !== 16 || view.getUint16(20, true) !== 1 || view.getUint16(22, true) !== 1) return null;
  if (view.getUint32(24, true) !== WAV_RATE || view.getUint16(34, true) !== 16) return null;
  const dataBytes = view.getUint32(40, true);
  if (dataBytes === 0 || dataBytes !== bytes.length - HEADER) return null;
  return dataBytes / (WAV_RATE * 2);
}
