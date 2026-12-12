/* The guardian card.

   Lived inside the region list screen while that was the only place a duel
   could be started from. The Duels tab shows all four of them, so it moved
   here — one card, two callers, no chance of the sealed-state wording drifting
   between the place you meet a guardian and the place you go looking for one. */

import { PATH_BY_ID } from '@/content/zones';
import { useStore } from '@/lib/store';
import { useNavigate } from '@/lib/router';
import { sfx } from '@/lib/sfx';
import type { CSSProperties } from 'react';
import type { SectionId } from '@/types';
import { bossFor } from '@/game/bosses';
import { BossArt } from '@/game/BossArt';
import { Glyph } from '@/components/Icon';
import { LockSigil } from '@/game/Sigils';

/** Landmarks cleared in a region, and how many there are. */
export function regionStanding(
  progress: { zonesCleared: Record<string, number> },
  section: SectionId,
) {
  const nodes = PATH_BY_ID[section]?.nodes ?? [];
  return {
    cleared: nodes.filter((n) => progress.zonesCleared[n.id] !== undefined).length,
    total: nodes.length,
  };
}

export function BossCard({
  section,
  cleared,
  total,
}: {
  section: SectionId;
  cleared: number;
  total: number;
}) {
  const navigate = useNavigate();
  const { progress } = useStore();
  const boss = bossFor(section);
  if (!boss) return null;

  const unlocked = cleared >= total && total > 0;
  const beaten = progress.achievements.includes(`boss-${boss.id}`);

  const state = beaten ? 'beaten' : unlocked ? 'awake' : 'sealed';

  return (
    <button
      type="button"
      onClick={() => {
        sfx.select();
        navigate({ name: 'boss', section });
      }}
      className="guardian"
      data-state={state}
      style={{ '--g-accent': boss.color } as CSSProperties}
    >
      <span className="guardian-art">
        <BossArt section={section} state={beaten ? 'defeated' : 'idle'} />
      </span>
      <span className="guardian-body">
        <span className="hm-label">
          {beaten ? 'Guardian defeated' : unlocked ? 'Guardian awake' : 'The guardian'}
        </span>
        <span className="guardian-name">{boss.name}</span>
        <span className="guardian-detail">
          {beaten
            ? 'Its Seal is broken. Fight it again any time for practice.'
            : unlocked
              ? "Every landmark is cleared. Win the duel to break this region's Seal."
              : `Waits at the end of the road. Clear all ${total} landmarks to wake it, ${cleared} so far.`}
        </span>
      </span>
      <span className="guardian-cta">
        {unlocked ? (
          <>
            {beaten ? 'Rematch' : 'Fight'}
            <Glyph name="chevronRight" size={14} strokeWidth={2} />
          </>
        ) : (
          <>
            <LockSigil size={14} /> Sealed
          </>
        )}
      </span>
    </button>
  );
}
