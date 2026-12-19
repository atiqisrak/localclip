import { Code, DataTable, LinkCards, P } from '../blocks';
import type { DocGroup } from '../types';

export const gettingStarted: DocGroup = {
  label: 'Getting started',
  sections: [
    {
      id: 'overview',
      nav: 'Overview',
      title: 'How localclip works',
      variant: 'hero',
      keywords: 'intro static export no backend browser',
      body: (
        <>
          <P lead>
            localclip turns a long landscape video into captioned 9:16 clips. Transcription, clip scoring, face-tracked
            cropping and MP4 rendering all run in your browser. There is no backend: the app is a static export, so
            there is nowhere for your video to go.
          </P>
          <LinkCards
            items={[
              { href: '#settings', title: 'Pick a model', body: 'Speed vs accuracy', tint: 'bg-lilac-soft' },
              { href: '#pipeline', title: 'The pipeline', body: 'Decode to MP4, step by step', tint: 'bg-lime-soft' },
              { href: '#verify', title: 'Verify privacy', body: 'Run it offline', tint: 'bg-peach' },
            ]}
          />
        </>
      ),
    },
    {
      id: 'requirements',
      nav: 'Browser support',
      title: 'Browser support',
      keywords: 'chrome edge firefox safari webcodecs webgpu wasm requirements',
      body: (
        <>
          <P>
            Export needs WebCodecs video and audio encoding. Before it starts, the app checks for{' '}
            <Code>VideoEncoder</Code>, <Code>AudioDecoder</Code>, <Code>Worker</Code> and <Code>OffscreenCanvas</Code>.
          </P>
          <DataTable
            strongFirst
            head={['Browser', 'Status']}
            rows={[
              ['Chrome / Edge 113+', 'Full support. WebGPU for Whisper, WebCodecs for encoding.'],
              ['Other recent Chromium', 'Works when WebCodecs encoding is present. Whisper falls back to WASM without WebGPU.'],
              ['Firefox / Safari', 'Shows an explanatory screen if the required APIs are missing.'],
            ]}
          />
        </>
      ),
    },
    {
      id: 'settings',
      nav: 'Advanced settings',
      title: 'Advanced settings: transcription model',
      keywords: 'whisper model tiny base multilingual language accuracy',
      body: (
        <>
          <P>
            The app uses <Code>tiny.en</Code> by default. Switch models from the Advanced settings link under the drop
            zone.
          </P>
          <DataTable
            head={['Model', 'Best for', 'Trade-off']}
            rows={[
              [<Code key="m">whisper-tiny.en</Code>, 'English, default', 'Fastest, smallest download'],
              [<Code key="m">whisper-base.en</Code>, 'English, accuracy', 'Slower, bigger download'],
              [<><Code>tiny</Code> (multilingual)</>, 'Other languages', 'Lower accuracy'],
            ]}
          />
        </>
      ),
    },
  ],
};
