import type { ReactNode } from 'react';

export interface DocSection {
  /** Anchor id, used in the URL hash and the sidebar. */
  id: string;
  /** Sidebar label. */
  nav: string;
  /** Heading shown on the page. */
  title: string;
  /** Extra words the search box should match (body text isn't indexed). */
  keywords?: string;
  /** hero: page title block. dark: inverted card. */
  variant?: 'hero' | 'dark';
  body: ReactNode;
}

export interface DocGroup {
  label: string;
  sections: DocSection[];
}
