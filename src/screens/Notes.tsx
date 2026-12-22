/* The notes library and the note reader.

   This is the longest-form reading in the app, so it commits fully to the
   study register: warm paper, serif body at a 66-character measure, and a
   single unbroken column. Nothing on the page is filled — each part is named
   by a coloured label instead, because five differently tinted boxes on cream
   parchment read as white cards punched into the sheet. The only arcade
   elements are the progress chrome above the sheet and the reward on
   finishing a page. */

import { useEffect, useMemo, useRef, useState } from 'react';
import { SECTION_BY_ID, allNotePages, getNotePage, notesFor, useContent } from '@/content';
import { hrefFor, useNavigate } from '@/lib/router';
import { useStore } from '@/lib/store';
import { sfx } from '@/lib/sfx';
import { shareLink, type ShareResult } from '@/lib/share';
import { cx } from '@/lib/utils';
import type { NoteBlock, SectionId } from '@/types';
import { BackLink, Page } from '@/components/Shell';
import {
  Button,
  EmptyState,
  LEADING_ICON,
  ProgressBar,
  SectionHeading,
  SectionTabs,
} from '@/components/ui';
import { Glyph } from '@/components/Icon';
import { Vista, type VistaScene } from '@/components/Vista';
import { RichText } from '@/components/RichText';

const UNIT_SCENES: VistaScene[] = [
  'lake',
  'forest',
  'peaks',
  'dunes',
  'valley',
  'library',
  'tower',
];

/* ------------------------------------------------------------- library */

export function NotesScreen({ section }: { section?: string }) {
  useContent({ notes: true });
  const { progress } = useStore();
  const navigate = useNavigate();
  const active = (section as SectionId) ?? 'english';
  const meta = SECTION_BY_ID[active];

  if (!meta) {
    return (
      <Page>
        <EmptyState
          title="Section not found"
          detail="Pick one of the four ACT sections."
          action={
            <Button
              variant="primary"
              onClick={() => navigate({ name: 'notes', section: 'english' })}
            >
              English notes
            </Button>
          }
        />
      </Page>
    );
  }

  const units = notesFor(active);
  const readInSection = units.reduce(
    (n, unit) => n + unit.pages.filter((p) => progress.notesRead.includes(p.id)).length,
    0,
  );
  const totalInSection = units.reduce((n, unit) => n + unit.pages.length, 0);

  return (
    <Page>
      <SectionHeading
        eyebrow={`${progress.notesRead.length} of ${allNotePages().length} pages read overall`}
        title="Library"
        scene="library"
        detail="Short pages that teach exactly what the ACT asks. Each one ends with a check question."
      />

      <SectionTabs active={active} hrefFor={(id) => hrefFor({ name: 'notes', section: id })} />

      <div className="lb">
        <aside className="lb-index" aria-label="Units">
          <p className="hm-label">
            {readInSection} of {totalInSection} read
          </p>
          <span className="hm-bar" aria-hidden="true">
            <i
              style={{
                transform: `scaleX(${totalInSection ? readInSection / totalInSection : 0})`,
                background: meta.fill,
              }}
            />
          </span>
          <ol className="lb-units">
            {units.map((unit) => {
              const readHere = unit.pages.filter((pg) => progress.notesRead.includes(pg.id)).length;
              return (
                <li key={unit.id}>
                  <a href={`#unit-${unit.id}`} onClick={(e) => jumpTo(e, `unit-${unit.id}`)}>
                    <span className="min-w-0 flex-1 truncate">{unit.label}</span>
                    <span className="hm-small">
                      {readHere}/{unit.pages.length}
                    </span>
                  </a>
                </li>
              );
            })}
          </ol>
        </aside>

        <div className="lb-body">
          {units.map((unit, u) => (
            <section key={unit.id} id={`unit-${unit.id}`} className="lb-unit">
              <div className="lb-unit-head">
                <Vista
                  scene={UNIT_SCENES[u % UNIT_SCENES.length] ?? 'valley'}
                  className="lb-unit-vista"
                />
                <h2 className="lb-unit-title">{unit.label}</h2>
                <span className="lb-unit-count">
                  {unit.pages.filter((p) => progress.notesRead.includes(p.id)).length} of{' '}
                  {unit.pages.length} read
                </span>
              </div>
              <div className="lb-pages">
                {unit.pages.map((page) => {
                  const read = progress.notesRead.includes(page.id);
                  return (
                    <a
                      key={page.id}
                      href={hrefFor({ name: 'note', page: page.id })}
                      onClick={() => sfx.select()}
                      className="lb-page"
                      data-read={read || undefined}
                    >
                      <span className="lb-page-top">
                        <span className="hm-small">{page.minutes} min read</span>
                        <span className="lb-check" aria-hidden="true">
                          {read ? <Glyph name="check" size={12} strokeWidth={2.6} /> : null}
                        </span>
                      </span>
                      <span className="lb-page-title">
                        {page.title}
                        {read && <span className="sr-only"> (read)</span>}
                      </span>
                      <span className="lb-page-summary">{page.summary}</span>
                    </a>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </Page>
  );
}

/* In-page jumps without touching the hash, which is the router's. */
function jumpTo(event: React.MouseEvent, id: string) {
  event.preventDefault();
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* -------------------------------------------------------------- reader */

export function NoteReader({ pageId }: { pageId: string }) {
  useContent({ notes: true });
  const page = getNotePage(pageId);
  const navigate = useNavigate();
  const { progress, markNoteRead, hasStarted, continueAsGuest } = useStore();
  const [scrolled, setScrolled] = useState(0);
  /* Keyed by page, so the "copied" line does not follow you to the next one. */
  const [shared, setShared] = useState<{ page: string; result: ShareResult } | null>(null);
  const articleRef = useRef<HTMLElement>(null);

  /* Track read progress through the article, and mark the page complete once
     the reader actually reaches the end. */
  useEffect(() => {
    const onScroll = () => {
      const el = articleRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const total = rect.height - window.innerHeight;
      const seen = total > 0 ? Math.min(1, Math.max(0, -rect.top / total)) : 1;
      setScrolled(seen);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [pageId]);

  const siblings = useMemo(() => {
    if (!page) return { prev: null, next: null };
    const pages = allNotePages();
    const index = pages.findIndex((p) => p.id === page.id);
    return {
      prev: index > 0 ? pages[index - 1] : null,
      next: index >= 0 && index < pages.length - 1 ? pages[index + 1] : null,
    };
  }, [page]);

  if (!page) {
    return (
      <Page>
        <EmptyState
          title="Page not found"
          detail="That Library page does not exist any more."
          action={
            <Button variant="primary" onClick={() => navigate({ name: 'notes' })}>
              All pages
            </Button>
          }
        />
      </Page>
    );
  }

  const meta = SECTION_BY_ID[page.section];

  const alreadyRead = progress.notesRead.includes(page.id);

  return (
    <Page>
      {/* A visitor from a shared link has no Library to go back to yet. */}
      {hasStarted ? (
        <BackLink
          to={{ name: 'notes', section: page.section }}
          label={`${meta.name} in the Library`}
        />
      ) : (
        <BackLink to={{ name: 'landing' }} label="Home" />
      )}

      {/* reading progress */}
      <div className="sticky top-14 lg:top-3 z-30 mb-5">
        <ProgressBar value={scrolled} color={meta.color} height={5} label="Reading progress" />
      </div>

      <article ref={articleRef} className="sheet mx-auto max-w-3xl p-6 sm:p-10">
        <header className="mb-8 border-b-2 border-paper-edge pb-6">
          <div className="label-quill">
            {meta.name} · {page.unitLabel} · {page.minutes} min
          </div>
          <h1 className="mt-3 font-heading text-[clamp(1.7rem,4vw,2.4rem)] font-semibold leading-tight text-ink">
            {page.title}
          </h1>
          <p className="mt-3 font-read text-[1.05rem] italic leading-relaxed text-ink-soft">
            {page.summary}
          </p>
        </header>

        {/* One column at a reading measure. The spacing between parts comes
            from .lesson, so nothing needs a fill to look separated. */}
        <div className="lesson">
          {page.blocks.map((block, i) => (
            <NoteBlockView key={i} block={block} />
          ))}
        </div>

        <footer className="mt-10 border-t-2 border-paper-edge pt-7">
          {/* Marking a page read writes progress, and a visitor from a shared
              link has not started anything to write it to. They get the way
              in instead: the same guest start the landing page offers. */}
          {!hasStarted ? (
            <div className="text-center">
              <p className="mb-4 font-read text-[1.02rem] leading-relaxed text-ink-soft">
                This page is one of {allNotePages().length} in the free Library. Practice it with
                real questions, no account needed.
              </p>
              <Button
                variant="primary"
                size="lg"
                className="w-full"
                onClick={() => {
                  sfx.achieve();
                  continueAsGuest();
                  navigate({ name: 'onboarding' });
                }}
              >
                Practice free
              </Button>
            </div>
          ) : alreadyRead ? (
            <p className="text-center font-script text-[12px] uppercase tracking-wide text-[oklch(var(--c-feedback-correct))]">
              <Glyph name="check" size={12} strokeWidth={2.2} className={LEADING_ICON} />
              Page complete
            </p>
          ) : (
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              onClick={() => {
                markNoteRead(page.id);
                sfx.achieve();
              }}
            >
              Mark as read
            </Button>
          )}

          <div className="mt-5 flex items-start justify-between gap-3">
            {siblings.prev ? (
              <a
                href={hrefFor({ name: 'note', page: siblings.prev.id })}
                onClick={() => sfx.select()}
                className="min-w-0 flex-1 text-left"
              >
                <span className="label-quill block">Previous</span>
                <span className="mt-0.5 line-clamp-2 font-read text-[0.95rem] font-medium leading-snug text-ink">
                  {siblings.prev.title}
                </span>
              </a>
            ) : (
              <span className="flex-1" />
            )}
            {siblings.next && (
              <a
                href={hrefFor({ name: 'note', page: siblings.next.id })}
                onClick={() => sfx.select()}
                className="min-w-0 flex-1 text-right"
              >
                <span className="label-quill block">Next</span>
                <span className="mt-0.5 line-clamp-2 font-read text-[0.95rem] font-medium leading-snug text-ink">
                  {siblings.next.title}
                </span>
              </a>
            )}
          </div>

          {/* One lesson is the easiest thing in the app to pass on: a friend
              stuck on the same rule can read it without an account. */}
          <div className="mt-6 flex flex-col items-center gap-2 border-t border-paper-edge pt-5">
            <Button
              variant="ghost"
              onClick={() => {
                sfx.select();
                void shareLink({
                  title: page.title,
                  text: `${page.title}: a free ACT lesson.`,
                  url: `${window.location.origin}/${hrefFor({ name: 'note', page: page.id })}`,
                }).then((result) => setShared({ page: page.id, result }));
              }}
            >
              Send this lesson to a friend
            </Button>
            <p aria-live="polite" className="font-read text-[13.5px] text-ink-soft">
              {shared?.page === page.id &&
                shared.result === 'copied' &&
                'Link copied. Paste it anywhere.'}
              {shared?.page === page.id &&
                shared.result === 'failed' &&
                'Copy the address from the bar above to share it.'}
            </p>
          </div>
        </footer>
      </article>
    </Page>
  );
}

/* -------------------------------------------------------------- blocks */

function NoteBlockView({ block }: { block: NoteBlock }) {
  switch (block.type) {
    case 'p':
      return <RichText className="prose-quill">{block.text}</RichText>;

    case 'rule':
      return (
        <section className="ink-rule">
          {block.title && <h2 className="lesson-label">{block.title}</h2>}
          <RichText as="div" className="prose-quill">
            {block.text}
          </RichText>
        </section>
      );

    case 'example':
      return (
        <section className="ink-example">
          <div className="lesson-label">Worked example</div>
          {/* The prompt often carries A-D choices on their own lines. */}
          <RichText as="div" className="prose-quill whitespace-pre-line font-medium">
            {block.prompt}
          </RichText>

          <ol className="lesson-steps">
            {block.work.map((step, i) => (
              <li key={i}>
                <RichText as="span">{step}</RichText>
              </li>
            ))}
          </ol>

          <p className="mt-3.5 font-read text-[1.02rem] leading-relaxed text-ink">
            <span className="label-quill">Answer</span>{' '}
            <RichText as="span" className="font-semibold text-[oklch(var(--c-feedback-correct))]">
              {block.answer}
            </RichText>
          </p>
        </section>
      );

    case 'list':
      return (
        <section className="ink-list">
          <h2 className="lesson-label">{block.title}</h2>
          <ul className="lesson-items">
            {block.items.map((item, i) => (
              <li key={i}>
                <RichText as="span">{item}</RichText>
              </li>
            ))}
          </ul>
        </section>
      );

    case 'trap':
      return (
        <section className="ink-trap lesson-trap">
          <div className="lesson-label">Common traps</div>
          <ul className="lesson-items lesson-items-x">
            {block.items.map((item, i) => (
              <li key={i}>
                <RichText as="span">{item}</RichText>
              </li>
            ))}
          </ul>
        </section>
      );

    case 'table':
      return (
        <div className="overflow-x-auto rounded-lg border-2 border-paper-edge">
          <table className="quill-table">
            <thead>
              <tr>
                {block.head.map((h, i) => (
                  <th key={i} scope="col">
                    <RichText as="span">{h}</RichText>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j} className={j === 0 ? 'font-semibold' : undefined}>
                      <RichText as="span">{cell}</RichText>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );

    case 'check':
      return <CheckBlock block={block} />;

    default:
      return null;
  }
}

function CheckBlock({ block }: { block: Extract<NoteBlock, { type: 'check' }> }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const revealed = chosen !== null;

  return (
    <section className="ink-check lesson-check">
      <div className="lesson-label">Check yourself</div>
      <RichText as="div" className="prose-quill mb-4 font-medium">
        {block.q}
      </RichText>

      <div className="space-y-2">
        {block.choices.map((choice, i) => {
          const isCorrect = i === block.answer;
          const isChosen = i === chosen;
          return (
            <button
              key={i}
              type="button"
              disabled={revealed}
              onClick={() => {
                setChosen(i);
                if (isCorrect) sfx.correct();
                else sfx.wrong();
              }}
              className={cx(
                'choice',
                revealed && isCorrect && 'choice-correct',
                revealed && isChosen && !isCorrect && 'choice-wrong',
                revealed && 'choice-locked cursor-default',
              )}
            >
              <span className="choice-key">{'ABCD'[i]}</span>
              <RichText as="span" className="min-w-0 flex-1">
                {choice}
              </RichText>
            </button>
          );
        })}
      </div>

      {/* The verdict used to sit on a white card, which on parchment looked
          like a hole in the page. It is a coloured label now. */}
      {revealed && (
        <div className="mt-4 animate-fadein">
          <div
            className="mb-1.5 font-script text-[11.5px] font-semibold uppercase tracking-[0.14em]"
            style={{
              color:
                chosen === block.answer
                  ? 'oklch(var(--c-feedback-correct))'
                  : 'oklch(var(--c-feedback-wrong))',
            }}
          >
            <Glyph
              name={chosen === block.answer ? 'check' : 'cross'}
              size={12}
              strokeWidth={2.8}
              className={LEADING_ICON}
            />
            {chosen === block.answer ? 'Correct' : 'Not quite'}
          </div>
          <RichText as="div" className="font-read text-[1.02rem] leading-[1.72] text-ink">
            {block.explain}
          </RichText>
        </div>
      )}
    </section>
  );
}
