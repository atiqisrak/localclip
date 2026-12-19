import { Cards, Code, P, Steps } from '../blocks';
import type { DocGroup } from '../types';

export const howItWorks: DocGroup = {
  label: 'How it works',
  sections: [
    {
      id: 'pipeline',
      nav: 'The pipeline',
      title: 'The pipeline',
      keywords: 'ingest transcribe score frame render mediabunny whisper blazeface h.264 aac',
      body: (
        <Steps
          items={[
            {
              title: 'Ingest',
              body: 'mediabunny stream-decodes the file and resamples it to 16 kHz mono. An RMS energy envelope (250 ms) is computed alongside.',
            },
            {
              title: 'Transcribe',
              body: 'Whisper runs in a Web Worker (WebGPU, or WASM fallback) and returns word-level timestamps.',
            },
            { title: 'Score', body: 'The hook scorer picks 3–5 sentence-aligned clips of 20–55 s.' },
            { title: 'Frame', body: 'MediaPipe BlazeFace samples faces at 5 fps and builds a smoothed 9:16 crop path.' },
            {
              title: 'Render',
              body: (
                <>
                  A render worker draws frames and captions to an <Code>OffscreenCanvas</Code> and encodes H.264 + AAC
                  with WebCodecs.
                </>
              ),
            },
          ]}
        />
      ),
    },
    {
      id: 'scoring',
      nav: 'Hook scoring',
      title: 'Hook scoring',
      keywords: 'opener pace energy silence dead air',
      body: (
        <>
          <P>
            Each candidate clip gets a score you can read, not a black box. On the landing page these appear as “strong
            opening”, “energy” and “awkward silences”.
          </P>
          <Cards
            items={[
              { title: 'Opener triggers', body: 'Questions, numbers, “you” and contrarian openers.' },
              { title: 'Pace', body: 'Words per second.' },
              { title: 'Vocal energy', body: 'From the loudness envelope.' },
              { title: 'Dead-air penalty', body: 'Subtracted for long silences.' },
            ]}
          />
        </>
      ),
    },
    {
      id: 'crop',
      nav: 'Face-tracked crop',
      title: 'Face-tracked crop',
      keywords: 'blazeface deadzone smoothing speaker split 2-up',
      body: (
        <P>
          BlazeFace runs at 5 fps. A 4% deadzone and zero-phase smoothing keep the speaker framed without jitter. Click
          a face to lock the crop on them, or switch to a split 2-up layout for two speakers.
        </P>
      ),
    },
    {
      id: 'export',
      nav: 'Export formats',
      title: 'Export formats',
      keywords: 'mp4 srt json 1080 720 captions presets hormozi minimal terminal',
      body: (
        <P>
          <Code>.mp4</Code> at 1080×1920 or 720×1280, plus <Code>.srt</Code> subtitles and a <Code>.json</Code>{' '}
          transcript. Transcript edits (double-click a word; empty removes it) flow into all three. Caption presets:
          Hormozi Pop, Minimal Editorial, Terminal Mono.
        </P>
      ),
    },
  ],
};
