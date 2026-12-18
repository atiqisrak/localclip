import { ALL_FORMATS, AudioSampleSink, BlobSource, Input } from 'mediabunny';
import { StreamResampler, concatFloat32, downmix } from '@/lib/engine/resample';

export const WHISPER_RATE = 16000;

export interface IngestResult {
  /** 16 kHz mono PCM */
  audio: Float32Array;
  duration: number;
  hasVideo: boolean;
  videoWidth: number;
  videoHeight: number;
}

/**
 * Stream-decode a file's audio track to 16 kHz mono. Samples are decoded,
 * downmixed and resampled one packet at a time (never decodeAudioData on the
 * whole file). Everything stays on-device.
 */
export async function ingestFile(
  file: Blob,
  onProgress?: (fraction: number) => void,
): Promise<IngestResult> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error('No audio track found in this file.');
    const video = await input.getPrimaryVideoTrack();
    const duration = await input.computeDuration();

    const sink = new AudioSampleSink(track);
    const resampler = new StreamResampler(track.sampleRate, WHISPER_RATE);
    const parts: Float32Array[] = [];

    for await (const raw of sink.samples()) {
      // Drop decoder priming: frames before t=0 must not shift the timeline.
      let sample = raw;
      if (raw.timestamp < 0) {
        const skip = Math.round(-raw.timestamp * raw.sampleRate);
        if (skip >= raw.numberOfFrames) {
          raw.close();
          continue;
        }
        sample = raw.trim(skip);
        raw.close();
      }
      const planes: Float32Array[] = [];
      for (let c = 0; c < sample.numberOfChannels; c++) {
        const plane = new Float32Array(sample.numberOfFrames);
        sample.copyTo(plane, { planeIndex: c, format: 'f32-planar' });
        planes.push(plane);
      }
      const ts = sample.timestamp;
      sample.close();
      parts.push(resampler.push(downmix(planes)));
      if (duration > 0) onProgress?.(Math.min(1, ts / duration));
    }

    return {
      audio: concatFloat32(parts),
      duration,
      hasVideo: video !== null,
      videoWidth: video?.displayWidth ?? 0,
      videoHeight: video?.displayHeight ?? 0,
    };
  } finally {
    input.dispose();
  }
}
