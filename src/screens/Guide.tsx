/* "How it works": the same tour a new player sees before onboarding, kept
   reachable for anyone who skipped it or wants a reminder. */

import { Journey } from '@/components/Journey';
import { useNavigate } from '@/lib/router';

export function GuideScreen() {
  const navigate = useNavigate();
  const home = () => navigate({ name: 'home' });
  return <Journey doneLabel="Back to Home" skipLabel="Close" onDone={home} />;
}
