import { MAC_DOWNLOAD_URL } from '@/lib/download';
import { Code, CodeBlock, P } from '../blocks';
import type { DocGroup } from '../types';

export const more: DocGroup = {
  label: 'More',
  sections: [
    {
      id: 'mac',
      nav: 'Mac app (beta)',
      title: 'Mac app (beta)',
      keywords: 'macos apple silicon metal whisper.cpp desktop download quarantine notarized',
      body: (
        <>
          <P>
            Apple Silicon, macOS 14+. Same UI, but transcription uses whisper.cpp on the Metal GPU. Models download once
            and are checked against a SHA-256 checksum. <a href={MAC_DOWNLOAD_URL}>Download the latest build</a>. Builds
            are ad-hoc signed, not notarized: on first launch open{' '}
            <strong>System Settings → Privacy &amp; Security → Open Anyway</strong>, or run:
          </P>
          <CodeBlock>xattr -dr com.apple.quarantine /Applications/LocalClip.app</CodeBlock>
        </>
      ),
    },
    {
      id: 'dev',
      nav: 'Run it yourself',
      title: 'Run it yourself',
      keywords: 'clone install pnpm node dev build deploy vercel coop coep self-host',
      body: (
        <>
          <P>Node 22 and pnpm (pnpm-only repo). MIT licensed.</P>
          <CodeBlock>{`git clone https://github.com/atiqisrak/localclip.git
cd localclip
pnpm install
pnpm dev      # http://localhost:3066
pnpm test     # engine unit tests (Vitest)
pnpm build    # static export to out/`}</CodeBlock>
          <P>
            Deploy <Code>out/</Code> to any static host. <Code>vercel.json</Code> sets the COOP and COEP headers
            threaded WASM needs.
          </P>
        </>
      ),
    },
  ],
};
