/* What practice turns into when a free account has used the day's questions. */

import { Button } from '@/components/ui';
import { Vista } from '@/components/Vista';
import { FREE_DAILY_LIMIT } from '@/lib/membership';
import { useNavigate } from '@/lib/router';
import { sfx } from '@/lib/sfx';

function untilMidnight(): string {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const mins = Math.max(1, Math.round((end.getTime() - now.getTime()) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

export function DailySeal({
  onDone,
  doneLabel = 'See how today went',
}: {
  onDone?: () => void;
  doneLabel?: string;
}) {
  const navigate = useNavigate();
  return (
    <div className="seal" role="region" aria-label="Daily questions used">
      <Vista scene="night" className="seal-vista" />
      <div className="seal-body">
        <span className="seal-sigil" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="64" height="64">
            <circle cx="32" cy="32" r="29" fill="none" stroke="currentColor" strokeWidth="2.5" />
            <circle
              cx="32"
              cy="32"
              r="21"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeDasharray="3 4"
            />
            <rect x="22" y="29" width="20" height="15" rx="3" fill="currentColor" />
            <path
              d="M26 29v-4a6 6 0 0 1 12 0v4"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
            />
          </svg>
        </span>
        <span className="hm-label">The road is sealed for tonight</span>
        <h2 className="seal-title">You've done today's {FREE_DAILY_LIMIT} questions</h2>
        <p className="seal-detail">
          Free practice opens again in {untilMidnight()}. With Plus there's no daily limit, and you
          get full four-section timed tests.
        </p>
        <div className="seal-actions">
          <Button
            variant="primary"
            size="lg"
            onClick={() => {
              sfx.select();
              navigate({ name: 'upgrade' });
            }}
          >
            See Plus
          </Button>
          {onDone && (
            <Button variant="ghost" size="lg" onClick={onDone}>
              {doneLabel}
            </Button>
          )}
        </div>
        <p className="hm-small">
          Your Library pages and progress stay open while the road is sealed.
        </p>
      </div>
    </div>
  );
}
