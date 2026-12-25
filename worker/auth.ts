/** Access JWT verification for API requests routed through Cloudflare Static Assets.
 * Never grant access from an unverified header, cookie, or browser-supplied email.
 */
export const INITIAL_ADMIN_EMAIL = 'admin@example.invalid';

export type AccessConfig = {
  teamDomain?: string;
  audience?: string;
  adminSubject?: string;
};

export type AuthResult =
  | { ok: true; actor: { email: string; subject: string; role: 'admin' | 'demo'; expiresAt: number | null } }
  | { ok: false; status: 401 | 403 | 503; code: string };

type Jwk = JsonWebKey & { kid?: string; kty?: string; alg?: string; use?: string };
type CachedKeys = { teamDomain: string; keys: Jwk[]; until: number };
let cachedKeys: CachedKeys | null = null;

function decodePart(value: string): unknown {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid base64url');
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(padded), (char) => char.charCodeAt(0))));
}

function signatureBytes(value: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid signature');
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

function trustedTeamDomain(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(url.hostname) || url.port || url.pathname !== '/' || url.search || url.hash) return null;
    return url.origin;
  } catch { return null; }
}

function configured(config: AccessConfig): { teamDomain: string; audience: string; adminSubject: string } | null {
  const teamDomain = trustedTeamDomain(config.teamDomain);
  const audience = config.audience?.trim();
  const adminSubject = config.adminSubject?.trim();
  if (!teamDomain || !audience || !adminSubject || audience.length > 256 || adminSubject.length > 256) return null;
  return { teamDomain, audience, adminSubject };
}

async function signingKeys(teamDomain: string, fetcher: typeof fetch, now: number, refresh = false): Promise<Jwk[]> {
  if (fetcher === fetch && !refresh && cachedKeys?.teamDomain === teamDomain && cachedKeys.until > now) return cachedKeys.keys;
  const response = await fetcher(`${teamDomain}/cdn-cgi/access/certs`, { redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error('Access certificates unavailable');
  const source = await response.text();
  if (source.length > 200_000) throw new Error('Access certificates too large');
  const data = JSON.parse(source) as { keys?: unknown };
  if (!Array.isArray(data.keys) || data.keys.length < 1 || data.keys.length > 8) throw new Error('Invalid Access certificates');
  const keys = data.keys.filter((key): key is Jwk => !!key && typeof key === 'object' && (key as Jwk).kty === 'RSA' && (key as Jwk).alg === 'RS256' && (key as Jwk).use === 'sig' && typeof (key as Jwk).kid === 'string');
  if (!keys.length) throw new Error('No Access signing key');
  if (fetcher === fetch) cachedKeys = { teamDomain, keys, until: now + 300_000 };
  return keys;
}

export async function verifyAccessJwt(token: string | null, config: AccessConfig, fetcher: typeof fetch = fetch, now = Date.now()): Promise<AuthResult> {
  const expected = configured(config);
  if (!expected) return { ok: false, status: 503, code: 'AUTH_NOT_CONFIGURED' };
  if (!token) return { ok: false, status: 401, code: 'AUTH_REQUIRED' };
  if (token.length > 16_384) return { ok: false, status: 401, code: 'AUTH_INVALID' };
  try {
    const parts = token.split('.');
    if (parts.length !== 3) throw new Error('Invalid JWT shape');
    const header = decodePart(parts[0]) as Record<string, unknown>;
    const claims = decodePart(parts[1]) as Record<string, unknown>;
    if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid || !claims) throw new Error('Invalid JWT header');
    let keys = await signingKeys(expected.teamDomain, fetcher, now);
    let jwk = keys.find((key) => key.kid === header.kid);
    if (!jwk && fetcher === fetch) {
      keys = await signingKeys(expected.teamDomain, fetcher, now, true);
      jwk = keys.find((key) => key.kid === header.kid);
    }
    if (!jwk) throw new Error('Signing key not found');
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const signatureValid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, signatureBytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    if (!signatureValid) throw new Error('Invalid JWT signature');
    const seconds = Math.floor(now / 1000);
    if (claims.iss !== expected.teamDomain || !((typeof claims.aud === 'string' && claims.aud === expected.audience) || (Array.isArray(claims.aud) && claims.aud.includes(expected.audience)))) throw new Error('Invalid JWT issuer/audience');
    if (typeof claims.iat !== 'number' || typeof claims.exp !== 'number' || !Number.isInteger(claims.iat) || !Number.isInteger(claims.exp) || claims.iat > seconds + 60 || claims.exp <= seconds || claims.exp <= claims.iat || claims.exp - claims.iat > 3600 || (typeof claims.nbf === 'number' && claims.nbf > seconds)) throw new Error('Invalid JWT lifetime');
    if (typeof claims.sub !== 'string' || !claims.sub || typeof claims.email !== 'string') throw new Error('Missing JWT identity');
    if (claims.sub !== expected.adminSubject || claims.email !== INITIAL_ADMIN_EMAIL) return { ok: false, status: 403, code: 'AUTH_FORBIDDEN' };
    return { ok: true, actor: { email: claims.email, subject: claims.sub, role: 'admin', expiresAt: claims.exp } };
  } catch {
    return { ok: false, status: 401, code: 'AUTH_INVALID' };
  }
}

export function isLocalDemoRequest(url: URL, developmentBuild: boolean): boolean {
  return developmentBuild && url.protocol === 'http:' && ['127.0.0.1', 'localhost', 'local.test'].includes(url.hostname);
}

export function isAllowedOrigin(request: Request, options: { allowMissingMutationOrigin?: boolean } = {}): boolean {
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return false;
  if (request.headers.get('Sec-Fetch-Site') === 'cross-site') return false;
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method.toUpperCase()) && !origin && !options.allowMissingMutationOrigin) return false;
  return true;
}
