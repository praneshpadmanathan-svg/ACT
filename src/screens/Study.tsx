/* The Study tab — one subject's road, as a list.

   This was `PathScreen`, the text alternative to hunting for pins on the
   painted map. When the map went it was already the better screen: the same
   landmarks in the same order with the same lock and cleared sigils, legible
   at a glance, and reachable by keyboard. It only needed the things the map
   used to carry — the subject switcher, the guardian, the start-of-game road
   choice and the guide — handed to it.

   The in-world region name stays the heading. The realm did not stop existing
   when its illustration did, and "The Grammar Village" is still what the story
   chain, the guardians and the Codex all call this place. */

import { PATH_BY_ID } from '@/content/zones';
import { SECTION_BY_ID } from '@/content/sections';
import { REGIONS } from '@/content/regionFlavor';
import { useStore } from '@/lib/store';
import { hrefFor, useNavigate } from '@/lib/router';
import { useZoneProgress } from '@/lib/zoneProgress';
import { sfx } from '@/lib/sfx';
import { cx } from '@/lib/utils';
import type { SectionId } from '@/types';
import { Page } from '@/components/Shell';
import { Button, EmptyState, SectionTabs } from '@/components/ui';
import { Art } from '@/components/Art';
import type { CSSProperties } from 'react';
import { Wizzy } from '@/game/Wizzy';
import { RoadChooser } from '@/game/RoadChooser';
import { PROLOGUE_ID } from '@/game/story';
import { BossCard } from '@/game/BossCard';
import { ClearedSigil, LockSigil } from '@/game/Sigils';
import { m, riseItem, staggerList } from '@/lib/motion';
import { Glyph } from '@/components/Icon';

export function StudyScreen({ section }: { section?: string }) {
  const navigate = useNavigate();
  const { progress } = useStore();
  const { cleared: clearedOverall } = useZoneProgress();

  const sectionId = (section as SectionId) ?? 'english';
  const path = PATH_BY_ID[sectionId];
  const meta = SECTION_BY_ID[sectionId];
  const region = REGIONS[sectionId];

  /* Asked once, before any ground has been taken — but not until Wizzy has
     explained what the Grey is and what breaking the four Seals does.

     Sitting the chooser above the story on z-index was not enough: both
     mounted at once, so a first-time player met a panel demanding they pick a
     road stacked behind a wizard mid-sentence about why any of it matters.
     Waiting on the prologue makes it a sequence — here is the world, here is
     what is eating it, now choose where you start. */
  const heardPrologue = (progress.storySeen ?? []).includes(PROLOGUE_ID);
  const chooseRoad = clearedOverall === 0 && !progress.startRegion && heardPrologue;

  if (!path || !meta || !region) {
    return (
      <Page>
        <EmptyState
          title="No such region"
          detail="That subject does not exist. Head back and pick one of the four."
          action={
            <Button variant="primary" onClick={() => navigate({ name: 'path' })}>
              Back to Study
            </Button>
          }
        />
      </Page>
    );
  }

  /* The gate is here, on the route, and not on the subject pill.
     `#/path/math` is a URL: it is in browser history, it is what the Camp
     suggestion card links to, and it is what a bookmark holds. Hiding the pill
     would leave every one of those paths open, so the check has to live where
     the screen is decided rather than where the link is drawn.

     What survives the gate is deliberate — the heading, the region name, the
     pills. A person who lands here should be able to see which road this is,
     read why it costs money, and step back to English in one tap, rather than
     hitting a blank wall with no way out but the back button. */
  const done = path.nodes.filter((n) => progress.zonesCleared[n.id] !== undefined).length;
  let unlockedSeen = false;

  const pct = path.nodes.length ? done / path.nodes.length : 0;

  return (
    <>
      <Page className="st">
        <header className="st-hero" style={{ '--st-accent': region.color } as CSSProperties}>
          <Art name={`region-${sectionId}`} priority sizes="100vw" className="st-hero-art" />
          <div className="st-hero-body">
            <p className="page-head-kicker">
              {meta.name}
              <span className="hm-dot" aria-hidden="true" />
              {meta.questionCount} questions in {meta.minutes} minutes
            </p>
            <h1 className="page-head-title">{region.title}</h1>
            <p className="st-hero-detail">{meta.blurb}</p>
            <div className="st-hero-progress">
              <span className="hm-bar" aria-hidden="true">
                <i style={{ transform: `scaleX(${pct})`, background: region.color }} />
              </span>
              <span className="hm-small">
                {done} of {path.nodes.length} landmarks cleared
              </span>
            </div>
          </div>
        </header>

        <div className="st-bar">
          <SectionTabs
            active={sectionId}
            hrefFor={(id) => hrefFor({ name: 'path', section: id })}
          />
          <a href={hrefFor({ name: 'drills', section: meta.id })} className="hm-link st-practise">
            Practise {meta.name} freely
          </a>
        </div>

        {/* A route, not a list of cards.

            The landmarks were never rows in a table — they were places on a
            road, and that was the one thing the painted map carried that the
            flat list dropped. A gilt thread down the disc column gives it back
            for two pixels of width: bright behind the ground you have taken,
            stopping at the disc you are standing on, dim ahead of you. The
            data, the order, the locks and the destination are all unchanged.

            Staggered so the road assembles itself down the page rather than
            appearing all at once. */}
        <m.ol className="route" variants={staggerList} initial="initial" animate="animate">
          {path.nodes.map((zone, index) => {
            const best = progress.zonesCleared[zone.id] ?? null;
            const cleared = best !== null;
            let locked = false;
            if (!cleared) {
              if (unlockedSeen) locked = true;
              else unlockedSeen = true;
            }
            /* One string drives the thread's gradient, the disc's treatment and
               the row's elevation, so the three can never disagree about which
               landmark you are standing on. */
            const state = cleared ? 'cleared' : locked ? 'locked' : 'current';

            return (
              <m.li key={zone.id} className="route-step" data-state={state} variants={riseItem}>
                {/* The disc sits in the gutter, on the thread, outside the card:
                    a place on the road rather than a badge on a row. It takes no
                    clicks — the card beside it already goes there, and a second
                    hit area for one destination is only a way to miss. Hidden
                    from the reading order for the same reason it is redundant to
                    the eye: an <ol> already numbers itself, `disabled` already
                    says locked, and the score already says cleared.

                    The drawn sigils are the old map pins. This list once showed
                    a 🔒 emoji, which rendered differently on every platform and
                    matched nothing else on the screen. */}
                <span
                  aria-hidden="true"
                  className={cx(
                    'route-node pointer-events-none',
                    cleared
                      ? 'route-node-cleared'
                      : locked
                        ? 'route-node-locked'
                        : 'route-node-current',
                  )}
                  style={
                    cleared
                      ? { background: region.color, color: 'oklch(var(--c-leather-950))' }
                      : undefined
                  }
                >
                  {cleared ? (
                    <ClearedSigil size={19} />
                  ) : locked ? (
                    <LockSigil size={18} />
                  ) : (
                    <span className="num text-[15px]">{index + 1}</span>
                  )}
                </span>

                <button
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    sfx.select();
                    navigate({ name: 'zone', zone: zone.id });
                  }}
                  className="route-card"
                >
                  <span className="min-w-0 flex-1">
                    <span className="route-title">{zone.name}</span>
                    <span className="route-sub">
                      {locked ? 'Opens after the landmark before it' : zone.sub}
                    </span>
                  </span>

                  {best !== null ? (
                    <span className="route-score" style={{ color: region.color }}>
                      {best}%
                    </span>
                  ) : (
                    state === 'current' && (
                      <span className="route-go">
                        Start
                        <Glyph name="chevronRight" size={14} strokeWidth={2} />
                      </span>
                    )
                  )}
                </button>
              </m.li>
            );
          })}
        </m.ol>

        {/* The guardian stands where the road ends, not above it. */}
        <BossCard section={sectionId} cleared={done} total={path.nodes.length} />

        {/* Room for Wizzy, who is fixed to the bottom corner and about 150px
            tall: without it the last landmarks sat under him at full scroll. */}
        {!chooseRoad && heardPrologue && <div aria-hidden="true" className="h-40" />}
      </Page>

      {/* One Wizzy at a time: his standing tip bubble is also labelled "Wizzy
          the Guide", so during the prologue he was on screen twice at once — a
          card giving counsel, and over the top of it the same wizard
          introducing himself for the first time. */}
      {chooseRoad ? <RoadChooser /> : heardPrologue ? <Wizzy /> : null}
    </>
  );
}
