import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { TestSectionView } from './TestSectionView';
import type { RunnableQuestion } from './QuestionRunner';
import type { SectionProgress } from '@/lib/testSession';

vi.mock('@/lib/sfx', () => ({ sfx: { select: vi.fn() } }));
vi.mock('./Tools', () => ({ ToolDock: () => null }));
vi.mock('./PassagePanel', () => ({ PassagePanel: () => null }));
vi.mock('./TestReviewGrid', () => ({ TestReviewGrid: () => null }));
vi.mock('./RichText', () => ({
  RichText: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));

const q: RunnableQuestion = {
  id: 'q1',
  prompt: 'What is 1 + 1?',
  promptFormat: 'markdown',
  choices: [
    { key: 'a', text: '2', format: 'markdown' },
    { key: 'b', text: '3', format: 'markdown' },
    { key: 'c', text: '4', format: 'markdown' },
    { key: 'd', text: '5', format: 'markdown' },
  ],
  correctKey: 'a',
  why: { a: '', b: '', c: '', d: '' },
  topic: 'Arithmetic',
  section: 'math',
  difficulty: 'easy',
};

it('a crossed-out choice picked with its letter key is no longer crossed out', () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  let progress: SectionProgress = { answers: {}, flags: [], cursor: 0, ms: {} };
  const render = () =>
    root.render(
      <TestSectionView
        questions={[q]}
        progress={progress}
        title="Math"
        subtitle=""
        accent="gold"
        deadline={Date.now() + 60_000}
        limitSec={60}
        onSelect={(qid, key) => {
          progress = { ...progress, answers: { ...progress.answers, [qid]: key } };
          render();
        }}
        onFlag={() => {}}
        onMove={() => {}}
        onSubmit={() => {}}
        onExpire={() => {}}
        onExit={() => {}}
      />,
    );
  act(render);
  const strikeB = host.querySelector<HTMLButtonElement>('[aria-label="Cross out choice B"]')!;
  act(() => strikeB.click());
  expect(host.querySelectorAll('.choice-struck')).toHaveLength(1);

  // Pick B from the keyboard, then change the answer to C.
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', bubbles: true }));
  });
  expect(progress.answers.q1).toBe('b');
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true }));
  });
  expect(progress.answers.q1).toBe('c');
  // B was chosen since it was crossed out, so it must not come back struck.
  expect(host.querySelectorAll('.choice-struck')).toHaveLength(0);
  act(() => root.unmount());
  host.remove();
});
