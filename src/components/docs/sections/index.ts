import type { DocGroup } from '../types';
import { gettingStarted } from './getting-started';
import { howItWorks } from './how-it-works';
import { more } from './more';
import { privacy } from './privacy';

/** Page order = sidebar order. Add a section to a group file, or a new group here. */
export const DOC_GROUPS: DocGroup[] = [gettingStarted, howItWorks, privacy, more];
