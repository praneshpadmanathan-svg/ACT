import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { Scratchpad } from './Tools';

const KEY = 'act-command:scratch';

afterEach(() => {
  vi.useRealTimers();
  window.localStorage.clear();
});

function type(el: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

it('keeps what you wrote when the paper closes before the save would have run', () => {
  vi.useFakeTimers();
  const host = document.createElement('div');
  const root = createRoot(host);
  act(() => root.render(<Scratchpad />));
  const paper = host.querySelector('textarea')!;
  act(() => type(paper, 'x = 6'));
  // Closed 100ms after the last keystroke: the debounced write never fires.
  act(() => vi.advanceTimersByTime(100));
  act(() => root.unmount());
  expect(window.localStorage.getItem(KEY)).toBe('x = 6');
});

it('clears the saved paper straight away', () => {
  window.localStorage.setItem(KEY, 'old working');
  const host = document.createElement('div');
  const root = createRoot(host);
  act(() => root.render(<Scratchpad />));
  expect(host.querySelector('textarea')!.value).toBe('old working');
  const clear = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Clear')!;
  act(() => clear.click());
  expect(window.localStorage.getItem(KEY)).toBe('');
  act(() => root.unmount());
});
