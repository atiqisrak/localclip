import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  EncodedAudioPacketSource,
  EncodedPacketSink,
  EncodedVideoPacketSource,
  Input,
  Mp4OutputFormat,
  Output,
} from 'mediabunny';

/**
 * Join a video-only file and an audio-only file into one MP4 without re-encoding
 * (packets are copied as they are). YouTube serves 720p and above as separate
 * streams, and we do not ship ffmpeg, so this replaces yt-dlp's own merge step.
 */
export async function mergeAv(video: Blob, audio: Blob): Promise<Blob> {
  const vin = new Input({ source: new BlobSource(video), formats: ALL_FORMATS });
  const ain = new Input({ source: new BlobSource(audio), formats: ALL_FORMATS });
  try {
    const [vt, at] = await Promise.all([vin.getPrimaryVideoTrack(), ain.getPrimaryAudioTrack()]);
    if (!vt) throw new Error('The downloaded video file has no video track.');
    if (!at) throw new Error('The downloaded audio file has no audio track.');
    if (!vt.codec || !at.codec) throw new Error('Unsupported codec in the downloaded file.');
    const [vconf, aconf] = await Promise.all([vt.getDecoderConfig(), at.getDecoderConfig()]);

    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat(), target });
    const vsrc = new EncodedVideoPacketSource(vt.codec);
    const asrc = new EncodedAudioPacketSource(at.codec);
    output.addVideoTrack(vsrc);
    output.addAudioTrack(asrc);
    await output.start();

    // Both tracks must be fed at the same time: the muxer makes a track that runs ahead wait for the others.
    const copy = async (
      packets: AsyncGenerator<import('mediabunny').EncodedPacket>,
      add: (p: import('mediabunny').EncodedPacket, first: boolean) => Promise<void>,
    ) => {
      let first = true;
      for await (const p of packets) {
        await add(p, first);
        first = false;
      }
    };
    await Promise.all([
      copy(new EncodedPacketSink(vt).packets(), (p, first) =>
        vsrc.add(p, first && vconf ? { decoderConfig: vconf } : undefined),
      ),
      copy(new EncodedPacketSink(at).packets(), (p, first) =>
        asrc.add(p, first && aconf ? { decoderConfig: aconf } : undefined),
      ),
    ]);
    await output.finalize();

    if (!target.buffer) throw new Error('Joining video and audio produced no output.');
    return new Blob([target.buffer], { type: 'video/mp4' });
  } finally {
    vin.dispose();
    ain.dispose();
  }
}
