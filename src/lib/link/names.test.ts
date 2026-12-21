import { describe, expect, it } from 'vitest';
import { describeLinkError, mimeFor, safeFileName } from './names';

describe('safeFileName', () => {
  it('removes characters Windows and macOS reject', () => {
    expect(safeFileName('AC/DC: Back "In" Black?')).toBe('AC DC Back In Black');
  });
  it('drops control characters and collapses spaces', () => {
    expect(safeFileName('a\u0000b\n\n  c')).toBe('ab c');
  });
  it('does not start with a dot and is at most 80 characters', () => {
    expect(safeFileName('...hidden')).toBe('hidden');
    expect(safeFileName('x'.repeat(200)).length).toBe(80);
  });
  it('falls back when nothing is left', () => {
    expect(safeFileName('???')).toBe('video');
    expect(safeFileName('', 'clip')).toBe('clip');
  });
  it('keeps non-latin titles', () => {
    expect(safeFileName('ポッドキャスト 第1回')).toBe('ポッドキャスト 第1回');
  });
});

describe('mimeFor', () => {
  it('maps common extensions', () => {
    expect(mimeFor('mp4')).toBe('video/mp4');
    expect(mimeFor('WEBM')).toBe('video/webm');
    expect(mimeFor('m4a')).toBe('audio/mp4');
    expect(mimeFor('xyz')).toBe('');
  });
});

describe('describeLinkError', () => {
  it('explains sign-in walls without offering an update', () => {
    const p = describeLinkError("Sign in to confirm you're not a bot");
    expect(p.message).toMatch(/sign in/i);
    expect(p.canUpdate).toBe(false);
  });
  it('explains unavailable videos', () => {
    expect(describeLinkError('[youtube] abc: This video is unavailable').message).toMatch(/isn't available/);
  });
  it('explains unsupported links', () => {
    expect(describeLinkError("'hello world' is not a valid URL").message).toMatch(/recognizes/);
  });
  it('suggests an update when the site changed', () => {
    expect(describeLinkError('HTTP Error 403: Forbidden').canUpdate).toBe(true);
    expect(describeLinkError('Unable to extract initial data').canUpdate).toBe(true);
  });
  it('keeps the original text for unknown errors', () => {
    const p = describeLinkError('something odd');
    expect(p.message).toContain('something odd');
    expect(p.canUpdate).toBe(true);
  });
  it('reports network problems', () => {
    expect(describeLinkError('Download failed: error sending request').message).toMatch(/internet/);
  });
});
