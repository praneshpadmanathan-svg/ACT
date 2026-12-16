import { useEffect } from 'react';
import { noteSkeleton } from '@/lib/craft';

/* A light sweeps across the bars while the screen loads (craft.css), and the
   screen that replaces it takes over with a handoff (`SkeletonHandoff`). */
export function ScreenSkeleton() {
  useEffect(() => noteSkeleton(), []);
  return (
    <div
      className="screen-skeleton"
      role="status"
      aria-label="Loading your next screen"
      aria-busy="true"
    >
      <span className="sr-only">Loading your next screen</span>
      <div className="skeleton-line skeleton-short" />
      <div className="skeleton-line skeleton-title" />
      <div className="skeleton-line" />
      <div className="skeleton-cards">
        <div />
        <div />
        <div />
      </div>
    </div>
  );
}
