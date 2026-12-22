import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';

import type { Passage } from '@/types';
import { PassagePanel } from './PassagePanel';

const withTable: Passage = {
  id: 'p-test',
  title: 'Dissolved oxygen',
  figures: [
    {
      type: 'table',
      label: 'Table 1',
      caption: 'Oxygen by temperature',
      head: ['Temperature (°C)', 'Oxygen (mg/L)'],
      rows: [['10', '11.3']],
    },
  ],
};

const proseOnly: Passage = { id: 'p-prose', title: 'A story', text: 'Once.' };

function render(node: ReactNode) {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return { host, done: () => act(() => root.unmount()) };
}

const figureButton = (host: HTMLElement) =>
  [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Figure first'));

it('offers the figure-first steps on a passage with data, in practice', () => {
  const { host, done } = render(<PassagePanel passage={withTable} coach />);
  const button = figureButton(host);
  expect(button).toBeDefined();
  expect(host.querySelector('ol')).toBeNull();
  act(() => button!.click());
  expect(button!.getAttribute('aria-expanded')).toBe('true');
  expect(host.querySelectorAll('ol li')).toHaveLength(4);
  done();
});

it('stays out of the way without coach, and on prose passages', () => {
  const a = render(<PassagePanel passage={withTable} />);
  expect(figureButton(a.host)).toBeUndefined();
  a.done();
  const b = render(<PassagePanel passage={proseOnly} coach />);
  expect(figureButton(b.host)).toBeUndefined();
  b.done();
});
