/* Passing a link on: the phone's share sheet where there is one, the
 * clipboard where there is not.
 *
 * `shared` and `idle` need no message (the sheet itself was the feedback,
 * and dismissing it throws too, which is not an error worth showing);
 * `copied` and `failed` do, and the caller says them. */

export type ShareResult = 'shared' | 'idle' | 'copied' | 'failed';

export async function shareLink({
  title,
  text,
  url,
}: {
  title: string;
  text: string;
  url: string;
}): Promise<ShareResult> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch {
      return 'idle';
    }
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    return 'copied';
  } catch {
    return 'failed';
  }
}
