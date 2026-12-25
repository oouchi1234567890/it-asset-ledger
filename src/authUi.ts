export type AuthIssue = 'expired' | 'forbidden' | 'unavailable';
export const AUTH_EVENT = 'ledger-auth-issue';

export function issueForStatus(status: number): AuthIssue | null {
  if (status === 401) return 'expired';
  if (status === 403) return 'forbidden';
  if (status === 503) return 'unavailable';
  return null;
}

/** Adds Access's AJAX hint and announces API authentication failures without reading response bodies. */
export function installApiAuthObserver(win: Window): void {
  const original = win.fetch.bind(win);
  win.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : String(input), win.location.href);
    if (url.origin !== win.location.origin || !url.pathname.startsWith('/api/')) return original(input, init);
    const headers = new Headers(input instanceof Request ? input.headers : undefined);
    if (init?.headers) new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    headers.set('X-Requested-With', 'XMLHttpRequest');
    return original(input, { ...init, headers }).then((response) => {
      const issue = issueForStatus(response.status)
        ?? (response.redirected && new URL(response.url).origin !== win.location.origin ? 'expired' : null);
      if (issue) win.dispatchEvent(new CustomEvent<AuthIssue>(AUTH_EVENT, { detail: issue }));
      return response;
    });
  };
}
