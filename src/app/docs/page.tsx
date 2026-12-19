import type { Metadata } from 'next';
import { DocsShell } from '@/components/docs/DocsShell';

export const metadata: Metadata = {
  title: 'Docs | localclip',
  description:
    'How localclip works: browser support, Whisper models, the clip pipeline, hook scoring, face-tracked crop, export formats, privacy checks and the Mac app.',
  alternates: { canonical: '/docs' },
};

export default function DocsPage() {
  return <DocsShell />;
}
