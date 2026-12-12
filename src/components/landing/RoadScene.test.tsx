/* The landing scene's words have to be there whatever the motion setting:
   they are the page's heading and its first call to action. These pin that the
   hero and finale it is given are rendered, that each of the four roads gets
   its beat, and that reduced motion turns the scene into a still frame. The
   motion itself is CSS and scroll position, which jsdom cannot show. */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RoadScene } from './RoadScene';
import { shouldPlayIntro } from './IntroCurtain';

let host: HTMLDivElement;
let root: Root;

function stubMotion(reduce: boolean) {
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: reduce && query.includes('reduce'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
}

function mount() {
  act(() => {
    root.render(
      <RoadScene
        enterDelay={0}
        header={<nav aria-label="Site">header</nav>}
        hero={<h1 id="landing-title">Opening words</h1>}
        finale={<button type="button">Start practising</button>}
      />,
    );
  });
}

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('RoadScene', () => {
  it('renders the hero, a beat for each road, and the finale', () => {
    stubMotion(false);
    mount();
    expect(host.querySelector('h1')?.textContent).toBe('Opening words');
    const titles = [...host.querySelectorAll('.scene-beat-title')].map((h) => h.textContent);
    expect(titles).toEqual(['English', 'Reading', 'Math', 'Science']);
    expect(host.textContent).toContain('Start practising');
    expect(host.querySelectorAll('.scene-pin')).toHaveLength(5);
    expect(host.querySelector('.road-scene')?.getAttribute('data-still')).toBe('false');
  });

  it('is one still frame with reduced motion, with the opening words showing', () => {
    stubMotion(true);
    mount();
    expect(host.querySelector('.road-scene')?.getAttribute('data-still')).toBe('true');
    const hero = host.querySelector<HTMLElement>('.scene-beat-hero');
    expect(hero?.style.opacity).toBe('1');
  });
});

describe('shouldPlayIntro', () => {
  it('plays on a first visit at the top of the page', () => {
    stubMotion(false);
    expect(shouldPlayIntro()).toBe(true);
  });

  it('does not play with reduced motion', () => {
    stubMotion(true);
    expect(shouldPlayIntro()).toBe(false);
  });

  it('does not play twice in a session', () => {
    stubMotion(false);
    sessionStorage.setItem('act-intro-seen', '1');
    expect(shouldPlayIntro()).toBe(false);
  });
});
