// Cloudflare Access sign-in. When ACCESS_TEAM_DOMAIN and ACCESS_AUD are configured, the verified
// Access JWT is the ONLY source of identity: any client-supplied identity headers are removed and
// replaced from the token, so nobody can sign in by sending a header. Without that configuration
// the request is left untouched (existing platform sign-in keeps working).
export type AccessEnv = { ACCESS_TEAM_DOMAIN?: string; ACCESS_AUD?: string; REQUIRE_ACCESS?: string };
type Jwk = JsonWebKey & { kid?: string };
type Keys = { keys: Jwk[] };
export type KeyFetcher = (url: string) => Promise<Keys>;

const IDENTITY_HEADERS = ['oai-authenticated-user-id', 'oai-authenticated-user-email', 'oai-authenticated-user-full-name', 'oai-authenticated-user-full-name-encoding'];
const b64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
const json = (s: string) => JSON.parse(new TextDecoder().decode(b64(s)));

let cache: { at: number; domain: string; keys: Keys } | null = null;
const defaultFetch: KeyFetcher = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error('access keys unavailable');
  return r.json();
};

/** Returns the verified lower-cased email, or null for anything wrong (never throws). */
export async function verifyAccessJwt(token: string, env: Required<AccessEnv>, now = Date.now(), fetchKeys: KeyFetcher = defaultFetch): Promise<string | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const header = json(parts[0]), claims = json(parts[1]);
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;
    const domain = env.ACCESS_TEAM_DOMAIN.replace(/^https?:\/\//, '').replace(/\/$/, '');
    if (claims.iss !== 'https://' + domain) return null;
    const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!audience.includes(env.ACCESS_AUD)) return null;
    const seconds = Math.floor(now / 1000);
    if (typeof claims.exp !== 'number' || claims.exp <= seconds || (typeof claims.nbf === 'number' && claims.nbf > seconds + 60)) return null;
    let jwk: Jwk | undefined;
    for (const refresh of [false, true]) {
      if (refresh || !cache || cache.domain !== domain || now - cache.at > 3600_000) cache = { at: now, domain, keys: await fetchKeys(`https://${domain}/cdn-cgi/access/certs`) };
      jwk = cache.keys.keys.find((k) => k.kid === header.kid);
      if (jwk) break; // an unknown kid triggers exactly one refresh (key rotation)
    }
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
    const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
    return ok && /^[^@\s]+@[^@\s]+$/.test(email) ? email : null;
  } catch {
    return null;
  }
}

export const accessConfigured = (env: AccessEnv): env is Required<AccessEnv> => !!env.ACCESS_TEAM_DOMAIN && !!env.ACCESS_AUD;

/** Request with identity headers rebuilt from the verified token (or removed). Unchanged when Access is not configured. */
export async function withAccessIdentity(request: Request, env: AccessEnv, now = Date.now(), fetchKeys?: KeyFetcher): Promise<Request> {
  const configured = accessConfigured(env);
  // REQUIRE_ACCESS=1 makes a half-configured deployment fail closed instead of trusting spoofable headers.
  if (!configured && env.REQUIRE_ACCESS !== '1') return request;
  const headers = new Headers(request.headers);
  for (const name of IDENTITY_HEADERS) headers.delete(name);
  headers.delete('x-tripshare-session-trusted');
  const token = request.headers.get('cf-access-jwt-assertion') || '';
  const email = configured && token ? await verifyAccessJwt(token, env, now, fetchKeys) : null;
  if (email) { headers.set('oai-authenticated-user-id', email); headers.set('oai-authenticated-user-email', email); }
  return new Request(request, { headers });
}
