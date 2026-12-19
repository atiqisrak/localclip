import { P, TerminalList } from '../blocks';
import type { DocGroup } from '../types';

export const privacy: DocGroup = {
  label: 'Privacy',
  sections: [
    {
      id: 'verify',
      nav: 'Verify it’s local',
      title: 'Verify it’s local',
      variant: 'dark',
      keywords: 'privacy offline network devtools upload',
      body: (
        <>
          <P dark>
            The only network requests are one-time downloads of the model and WASM files (Hugging Face, jsDelivr,
            Google storage), which the browser caches.
          </P>
          <TerminalList
            items={[
              'Load a video once so the models cache',
              'DevTools → Network → Offline',
              'Run it again. No requests go out, and it still finishes.',
            ]}
          />
        </>
      ),
    },
  ],
};
