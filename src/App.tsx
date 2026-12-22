/* Route table and app shell composition. */

import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useNavigate, useRoute } from '@/lib/router';
import { PAYMENTS_ON } from '@/lib/membership';
import { useStore } from '@/lib/store';
import { onUpdateReady } from '@/lib/pwa';
import { startAnalytics, trackScreen } from '@/lib/analytics';
import { MotionProvider } from '@/lib/motion';
import { registerStage } from '@/lib/juice';
import { SideNav } from '@/components/Shell';
import { ConfettiCanvas, LevelUpOverlay, Toasts, XPPopups } from '@/components/Feedback';
import { StoryOverlay } from '@/game/StoryOverlay';
import { RegionBackdrop } from '@/game/RegionBackdrop';
import { ScreenSkeleton } from '@/components/ScreenSkeleton';
import { SkeletonHandoff } from '@/components/Craft';
import { LoadingScreen } from '@/components/LoadingScreen';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { reloadOnChunkError } from '@/lib/chunkReload';

/* The front door, and only the front door.
 *
 * Everything below this line is fetched when it is first needed. Landing is
 * not, because it is what a stranger sees before they have decided anything:
 * putting a spinner in front of the page that has to persuade them is a worse
 * trade than any number of kilobytes. */
import { Landing } from '@/screens/Landing';

/* ------------------------------------------------------- the other screens
 *
 * Every screen in the app used to be a static import, which meant one 543 kB
 * chunk containing the map, the duel, the score report and the privacy policy
 * — downloaded in full by someone who came to read the FAQ and left.
 *
 * The loaders are named so `prefetch` below can call the same function the
 * lazy component will call. A module is only ever fetched once; the second
 * call resolves out of the module cache, so warming a screen during idle time
 * makes the navigation that follows instant rather than duplicating work.
 *
 * `.then(m => ({ default: … }))` on each because these are named exports and
 * `lazy` wants a default. Written out one per line rather than through a
 * generic helper: the explicit form keeps each screen's real props type, and a
 * helper returning `ComponentType<any>` would quietly stop checking the eleven
 * screens that take parameters off the route.
 *
 * Each lazy one goes through `reloadOnChunkError` — see lib/chunkReload for
 * what a deploy does to an open tab. The prefetch below deliberately does not:
 * a stale chunk found while warming the cache in the background is no reason
 * to reload the page out from under someone reading it. */
const load = {
  auth: () => import('@/screens/Auth'),
  legal: () => import('@/screens/Legal'),
  explain: () => import('@/screens/Explain'),
  onboarding: () => import('@/screens/Onboarding'),
  guide: () => import('@/screens/Guide'),
  home: () => import('@/screens/Home'),
  study: () => import('@/screens/Study'),
  zone: () => import('@/screens/Zone'),
  boss: () => import('@/screens/Boss'),
  codex: () => import('@/screens/Codex'),
  notes: () => import('@/screens/Notes'),
  drills: () => import('@/screens/Drills'),
  diagnostic: () => import('@/screens/Diagnostic'),
  tests: () => import('@/screens/Tests'),
  stats: () => import('@/screens/Stats'),
  settings: () => import('@/screens/Settings'),
  feedback: () => import('@/screens/SendFeedback'),
  upgrade: () => import('@/screens/Upgrade'),
};

const Auth = lazy(() => reloadOnChunkError(load.auth()).then((m) => ({ default: m.Auth })));
const LegalScreen = lazy(() =>
  reloadOnChunkError(load.legal()).then((m) => ({ default: m.LegalScreen })),
);
const ExplainScreen = lazy(() =>
  reloadOnChunkError(load.explain()).then((m) => ({ default: m.ExplainScreen })),
);
const Onboarding = lazy(() =>
  reloadOnChunkError(load.onboarding()).then((m) => ({ default: m.Onboarding })),
);
const GuideScreen = lazy(() =>
  reloadOnChunkError(load.guide()).then((m) => ({ default: m.GuideScreen })),
);
const Home = lazy(() => reloadOnChunkError(load.home()).then((m) => ({ default: m.Home })));
const StudyScreen = lazy(() =>
  reloadOnChunkError(load.study()).then((m) => ({ default: m.StudyScreen })),
);
const ZoneScreen = lazy(() =>
  reloadOnChunkError(load.zone()).then((m) => ({ default: m.ZoneScreen })),
);
const BossScreen = lazy(() =>
  reloadOnChunkError(load.boss()).then((m) => ({ default: m.BossScreen })),
);
const CodexScreen = lazy(() =>
  reloadOnChunkError(load.codex()).then((m) => ({ default: m.CodexScreen })),
);
const NotesScreen = lazy(() =>
  reloadOnChunkError(load.notes()).then((m) => ({ default: m.NotesScreen })),
);
const NoteReader = lazy(() =>
  reloadOnChunkError(load.notes()).then((m) => ({ default: m.NoteReader })),
);
const DrillsScreen = lazy(() =>
  reloadOnChunkError(load.drills()).then((m) => ({ default: m.DrillsScreen })),
);
const DrillRunner = lazy(() =>
  reloadOnChunkError(load.drills()).then((m) => ({ default: m.DrillRunner })),
);
const ReviewScreen = lazy(() =>
  reloadOnChunkError(load.drills()).then((m) => ({ default: m.ReviewScreen })),
);
const BookmarksScreen = lazy(() =>
  reloadOnChunkError(load.drills()).then((m) => ({ default: m.BookmarksScreen })),
);
const DailyScreen = lazy(() =>
  reloadOnChunkError(load.drills()).then((m) => ({ default: m.DailyScreen })),
);
const DiagnosticScreen = lazy(() =>
  reloadOnChunkError(load.diagnostic()).then((m) => ({ default: m.DiagnosticScreen })),
);
const TestsScreen = lazy(() =>
  reloadOnChunkError(load.tests()).then((m) => ({ default: m.TestsScreen })),
);
const TestRunner = lazy(() =>
  reloadOnChunkError(load.tests()).then((m) => ({ default: m.TestRunner })),
);
const ReportScreen = lazy(() =>
  reloadOnChunkError(load.tests()).then((m) => ({ default: m.ReportScreen })),
);
const StatsScreen = lazy(() =>
  reloadOnChunkError(load.stats()).then((m) => ({ default: m.StatsScreen })),
);
const SettingsScreen = lazy(() =>
  reloadOnChunkError(load.settings()).then((m) => ({ default: m.SettingsScreen })),
);
const UpgradeScreen = lazy(() =>
  reloadOnChunkError(load.upgrade()).then((m) => ({ default: m.UpgradeScreen })),
);
const FeedbackScreen = lazy(() =>
  reloadOnChunkError(load.feedback()).then((m) => ({ default: m.FeedbackScreen })),
);

/** Routes that render their own full-screen chrome and suppress the top bar.
 *  The adventure map used to be here — a full-viewport game view with its own
 *  floating controls, which a nav bar over the top of ruined. Everything the
 *  map became is a normal tabbed screen and wears the nav like the rest. */
const BARE_ROUTES = new Set([
  'landing',
  'auth',
  'onboarding',
  'guide',
  'privacy',
  'terms',
  'cookies',
  'faq',
]);

/** Reachable without having started: the front door, everything legal, and the
 *  page that explains what the ACT is — which is no use at all behind a flow
 *  you have to enter before you can read it. */
const OPEN_ROUTES = new Set([
  'landing',
  'auth',
  'privacy',
  'terms',
  'cookies',
  'faq',
  'onboarding',
  /* A single Library page, so a post or a friend can link one lesson and the
     visitor reads it. The Library index and everything else stay behind the
     front door; `NoteReader` swaps its save-progress button for a way in. */
  'note',
]);

/* Warm the everyday screens once the browser has nothing better to do.
 *
 * Splitting without this trades one slow first paint for a stall on every
 * navigation, which is not obviously a better deal. The chunks below are the
 * ones the top bar links to, so they are wanted within a click or two of
 * arriving; fetching them during idle time means the click finds them already
 * in the module cache.
 *
 * Gated on having started, because a stranger reading the FAQ should not have
 * the whole game pulled down behind them. `requestIdleCallback` where it
 * exists (not Safari), a timeout where it does not — either way this must
 * never compete with the screen the person is actually looking at. */
function prefetchEverydayScreens() {
  /* A failure here is not worth reporting: the navigation that actually
     needs the chunk will meet the same failure and handle it. */
  const quiet = () => {};
  const warm = () => {
    load.home().catch(quiet);
    load.study().catch(quiet);
    load.drills().catch(quiet);
    load.notes().catch(quiet);
  };
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number })
    .requestIdleCallback;
  if (idle) idle(warm);
  else window.setTimeout(warm, 2000);
}

/* What a screen looks like while its chunk is in flight.
 *
 * Deliberately quiet and deliberately tall. A short fallback collapses the
 * page to nothing and then pushes it back, which reads as a glitch even when
 * the chunk arrives in 40ms; holding roughly a screen's height means the swap
 * is a fade rather than a jump. On a warm cache — which is every visit after
 * the first, and every visit at all once the service worker has precached the
 * build — this is on screen for a single frame or not at all. */
function ScreenFallback() {
  return <ScreenSkeleton />;
}

export default function App() {
  const route = useRoute();

  useEffect(() => {
    startAnalytics();
    trackScreen(route);
  }, [route]);
  const navigate = useNavigate();
  const { authReady, hasStarted, progress, authRedirect, clearAuthRedirect } = useStore();
  const confirmFailureShown = useRef(false);

  useEffect(() => {
    if (hasStarted) prefetchEverydayScreens();
  }, [hasStarted]);

  /* A reset link puts a live session in place and then has to be *used*, so it
     jumps the queue: whatever the URL said, the next thing on screen is the
     form for choosing a new password. */
  useEffect(() => {
    if (authRedirect?.flow !== 'reset') return;
    if (route.name === 'auth' && route.mode === 'reset') return;
    navigate({ name: 'auth', mode: 'reset' }, { replace: true });
  }, [authRedirect, route, navigate]);

  /* The landing page is the front door and stays reachable: it greets you
     every time you open the app, and shows 'Continue your quest' once there is
     progress to continue. Only the inner screens require having started.

     Onboarding is decided here rather than at the end of signing in, because
     the progress belonging to a just-adopted identity arrives through a state
     update that has not landed while the auth screen is still deciding where to
     go. One place, one rule, no race. */
  useEffect(() => {
    if (!authReady) return;

    if (!hasStarted && !OPEN_ROUTES.has(route.name)) {
      navigate({ name: 'landing' }, { replace: true });
      return;
    }
    if (hasStarted && !progress.profile && !OPEN_ROUTES.has(route.name)) {
      navigate({ name: 'onboarding' }, { replace: true });
    }
  }, [authReady, hasStarted, route.name, progress.profile, navigate]);

  /* Confirming your email has to *arrive* somewhere.

     The link comes back to `/?flow=confirm`, which carries no hash, so the
     router read it as the landing route — and landing is reachable without
     having started, so nothing moved you on. You clicked the link in your
     inbox, got signed in, and were shown the marketing page with a "Begin"
     button, as though the last two minutes had not happened. Now the session
     that link created is used: straight into the app. */
  useEffect(() => {
    if (authRedirect?.flow !== 'confirm') return;
    /* A link that failed — expired, or opened on a different device — used
       to be ignored here, leaving the student on the landing page with no
       word about what happened. The log-in screen shows why, once: going
       anywhere else afterwards forgets it. */
    if (!authRedirect.ok) {
      if (route.name === 'landing' && !confirmFailureShown.current) {
        confirmFailureShown.current = true;
        navigate({ name: 'auth', mode: 'signin' }, { replace: true });
      } else if (route.name !== 'auth') {
        clearAuthRedirect();
      }
      return;
    }
    clearAuthRedirect();
    if (route.name === 'landing' || route.name === 'auth') {
      navigate({ name: progress.profile ? 'home' : 'onboarding' }, { replace: true });
    }
  }, [authRedirect, clearAuthRedirect, route.name, progress.profile, navigate]);

  /* The cold-start screen, in its own file — see components/LoadingScreen
     for what it does and why it looks the way it does. */
  if (!authReady) return <LoadingScreen />;

  /* A visitor reading a shared lesson gets the page alone: the rail's links
     all lead to screens that would send them back to the front door. */
  const bare = BARE_ROUTES.has(route.name) || (!hasStarted && route.name === 'note');

  return (
    <MotionProvider>
      {/* The region's painted plate, behind the whole viewport.

          Here rather than inside `PathScreen` because of the wrappers below:
          the page wrapper animates `y: 12 → 0` and the stage wrapper takes a
          transform whenever something shakes it. A transform on an ancestor
          becomes the containing block for `position: fixed`, which would pin
          the backdrop to the page and scroll it away down a ten-landmark
          road. As a sibling of both it has no transformed ancestor. It sits at
          `-z-10`, so coming first in the DOM costs it nothing. See
          `game/RegionBackdrop` for the rest of it. */}
      {route.name === 'path' && <RegionBackdrop section={route.section ?? 'english'} />}

      {/* The stage: what a screen shake moves.

          Everything a hit should carry with it goes inside — the header and the
          route — and everything that must stay nailed to the viewport stays
          out. That is the same rule the backdrop above follows and it is the
          same reason: while the stage is transformed it is the containing block
          for any `position: fixed` descendant, so a toast or the story overlay
          rendered in here would drop by the scroll offset for the length of a
          shake. An intermittent bug that only appears while the screen is
          moving is not one anybody would enjoy finding.

          `lib/juice.ts` removes the transform when a shake ends rather than
          zeroing it, so this is a plain static div the rest of the time. */}
      <div ref={registerStage} className={bare ? undefined : 'lg:flex lg:min-h-dvh'}>
        {!bare && <SideNav />}

        {/* The page column. Its own stacking/flex context so the rail keeps a
            fixed 236px and the content takes what is left — `min-w-0` because a
            flex item defaults to `min-width:auto` and a wide table or code block
            inside a screen would otherwise widen the column rather than scroll
            inside it, pushing the rail off the left edge. */}
        <div className={bare ? undefined : 'min-w-0 lg:flex-1'}>
          {/* Screens animate in, and nothing waits on an animation to do it.

          This started as AnimatePresence with mode="wait" so the outgoing
          screen could animate away first. That gates mounting the next screen
          on the previous one's exit *completing* — and Motion is driven by
          requestAnimationFrame, which browsers stop entirely in a hidden tab.
          Navigate, switch tabs, come back, and the app is still showing the
          old screen with no way forward. Verified: in a hidden tab rAF fires
          zero frames per second and the exit never finishes.

          So the key remounts the wrapper and it animates in, unconditionally.
          The cost is losing a 160ms fade on the way out; the gain is that a
          decorative animation can never hold the app hostage. The key is the
          route identity rather than just its name, so paging between two note
          pages re-animates too.

          And it is CSS, not Motion. A Motion wrapper renders its `initial`
          style — opacity 0 — until its feature chunk loads and a frame runs,
          so a slow chunk or a hidden tab held a finished screen invisible. A
          keyframe needs neither, and starts from a visible 40% so that even a
          frozen first frame shows the page. */}
          {/* One boundary around the route, keyed with it. Keying matters: without
          it React keeps the boundary mounted across a navigation and reuses
          the previous screen as the fallback's sibling, so moving from a long
          page to a lazy one leaves the old page on screen until the new chunk
          lands. Keyed, the fallback shows immediately and the transition is
          honest about what is happening. */}
          {/* And a boundary per screen, inside the store. The only boundary
              used to be the one in main.tsx, above StoreProvider — so one
              screen's render error unmounted the store with it, and the way
              back was a full reload. Here, a crashed screen is replaced by
              the error panel with the navigation still around it, and the
              route key resets it on the next navigation. */}
          <div key={routeKey(route)} className="animate-pageIn">
            <ErrorBoundary scope="screen">
              <Suspense fallback={<ScreenFallback />}>
                <SkeletonHandoff>{renderRoute(route)}</SkeletonHandoff>
              </Suspense>
            </ErrorBoundary>
          </div>
        </div>
      </div>

      {/* Story runs above every screen so a chapter can fire wherever you
          happen to be when you earn it. */}
      {hasStarted && <StoryOverlay />}

      <UpdatePrompt />
      <ConfettiCanvas />
      <XPPopups />
      <Toasts />
      <LevelUpOverlay />
    </MotionProvider>
  );
}

/* A newer build is installed and waiting.

   Offered rather than applied. Reloading on its own would be fine on the Study
   tab and unforgivable eleven minutes into a timed section, and the service
   worker cannot tell the difference — so the person does. */
function UpdatePrompt() {
  const [apply, setApply] = useState<(() => void) | null>(null);

  useEffect(() => onUpdateReady((run) => setApply(() => run)), []);

  if (!apply) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-[130] flex justify-center p-4">
      <div className="panel-lit flex flex-wrap items-center gap-3 px-4 py-3 shadow-lg">
        <span className="font-read text-[14px] text-parchment-dim">A new version is ready.</span>
        <button
          type="button"
          onClick={apply}
          className="font-display text-[13px] font-semibold text-gold transition-colors hover:text-gold-bright"
        >
          Reload now
        </button>
        <button
          type="button"
          onClick={() => setApply(null)}
          className="font-script text-[11px] uppercase tracking-wide text-ink-faint transition-colors hover:text-parchment"
        >
          Later
        </button>
      </div>
    </div>
  );
}

/** Identity of the current screen, so a change of parameter transitions too.
 *
 *  Every parameter, not the first one present: a drill always has a section,
 *  so keying on that alone meant switching topic from the palette kept the old
 *  drill mounted, with its index running past the end of the new topic. */
function routeKey(route: ReturnType<typeof useRoute>): string {
  const { name, ...params } = route as Record<string, unknown> & { name: string };
  const detail = Object.keys(params)
    .sort()
    .map((k) => `${k}=${String(params[k] ?? '')}`)
    .join('&');
  return `${name}:${detail}`;
}

function renderRoute(route: ReturnType<typeof useRoute>) {
  switch (route.name) {
    case 'landing':
      return <Landing />;
    case 'auth':
      return <Auth mode={route.mode} />;
    case 'privacy':
      return <LegalScreen page="privacy" />;
    case 'terms':
      return <LegalScreen page="terms" />;
    case 'cookies':
      return <LegalScreen page="cookies" />;
    case 'faq':
      return <ExplainScreen />;
    case 'onboarding':
      return <Onboarding />;
    case 'guide':
      return <GuideScreen />;
    case 'home':
      return <Home />;
    case 'path':
      return <StudyScreen section={route.section} />;
    case 'zone':
      return <ZoneScreen zoneId={route.zone} />;
    /* The guardians live at the end of each road in Study now. The route stays
       so old links land somewhere sensible. */
    case 'duels':
      return <StudyScreen />;
    case 'boss':
      return <BossScreen section={route.section} />;
    case 'codex':
      return <CodexScreen />;
    case 'notes':
      return <NotesScreen section={route.section} />;
    case 'note':
      return <NoteReader pageId={route.page} />;
    case 'drills':
      return <DrillsScreen section={route.section} />;
    case 'drill':
      return <DrillRunner section={route.section} topic={route.topic} />;
    case 'review':
      return <ReviewScreen />;
    case 'bookmarks':
      return <BookmarksScreen />;
    case 'daily':
      return <DailyScreen />;
    case 'diagnostic':
      return <DiagnosticScreen />;
    case 'tests':
      return <TestsScreen />;
    case 'test':
      return <TestRunner config={route.config} />;
    case 'report':
      return <ReportScreen id={route.id} />;
    /* `profile` was its own screen and is now the same one. The route stays
       rather than 404-ing, because bookmarks and older links to `#/profile`
       exist and the thing they were pointing at still exists — it just lives
       on `stats` now. */
    case 'stats':
    case 'profile':
      return <StatsScreen />;
    case 'settings':
      return <SettingsScreen />;
    case 'feedback':
      return <FeedbackScreen />;
    case 'upgrade':
      /* While ACT Command is free there is nothing to upgrade to. */
      return PAYMENTS_ON ? <UpgradeScreen /> : <Home />;
    default:
      return <Home />;
  }
}
