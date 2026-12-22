import { afterEach, expect, it, vi } from 'vitest';

import { shareLink } from './share';

const link = { title: 'T', text: 'Read this', url: 'https://example.test/#/note/x' };

afterEach(() => {
  vi.unstubAllGlobals();
});

it('uses the share sheet when the browser has one', async () => {
  const share = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { share });
  expect(await shareLink(link)).toBe('shared');
  expect(share).toHaveBeenCalledWith(link);
});

it('treats a dismissed share sheet as nothing to report', async () => {
  vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(new Error('AbortError')) });
  expect(await shareLink(link)).toBe('idle');
});

it('copies the text and link where there is no share sheet', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  expect(await shareLink(link)).toBe('copied');
  expect(writeText).toHaveBeenCalledWith('Read this https://example.test/#/note/x');
});

it('says so when neither works', async () => {
  vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error()) } });
  expect(await shareLink(link)).toBe('failed');
});
