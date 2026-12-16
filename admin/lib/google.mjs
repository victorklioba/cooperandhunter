// Вхід в адмінку через Google (OpenID Connect, authorization code + PKCE).
// Доступ лише для email зі списку ADMIN_EMAILS. Пароль Google адмінка не бачить,
// діє захист самого акаунта Google (2FA).
import { randomBytes, createHash } from 'node:crypto';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);
const PENDING_MS = 10 * 60_000;

/** ADMIN_EMAILS="a@gmail.com, b@example.com" -> Set (нижній регістр) */
export function parseEmails(s) {
  return new Set(String(s || '').split(/[,\s]+/).map((e) => e.trim().toLowerCase()).filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)));
}

const b64url = (buf) => buf.toString('base64url');

/** Розбирає id_token (JWT) без перевірки підпису: токен отримано напряму від Google по HTTPS з client_secret. */
export function decodeIdToken(jwt) {
  const part = String(jwt || '').split('.')[1];
  if (!part) throw new Error('немає id_token');
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
}

export function createGoogleLogin({ clientId, clientSecret, redirectUri: defaultRedirect = '', emails, fetchImpl = globalThis.fetch, now = () => Date.now() }) {
  const pending = new Map(); // state -> { verifier, nonce, redirectUri, exp }

  return {
    enabled: Boolean(clientId && clientSecret && emails.size),

    /**
     * Адреса Google для входу і state, який треба покласти в cookie браузера.
     * redirectUri: адреса повернення на тому ж домені, де відкрили адмінку (Львів або Тернопіль).
     */
    start(redirectUri = defaultRedirect) {
      for (const [k, v] of pending) if (v.exp < now()) pending.delete(k);
      if (pending.size > 1000) pending.clear(); // захист пам'яті від масових запитів
      const state = b64url(randomBytes(24));
      const nonce = b64url(randomBytes(24));
      const verifier = b64url(randomBytes(48));
      pending.set(state, { verifier, nonce, redirectUri, exp: now() + PENDING_MS });
      const q = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email',
        state,
        nonce,
        code_challenge: b64url(createHash('sha256').update(verifier).digest()),
        code_challenge_method: 'S256',
        prompt: 'select_account',
      });
      return { url: `${AUTH_URL}?${q}`, state };
    },

    /**
     * Завершує вхід: код з адреси повернення -> email. cookieState: state з cookie цього браузера
     * (без нього хтось міг би підсунути свій вхід). Повертає email або кидає помилку з кодом.
     */
    async finish({ code, state, cookieState }) {
      const p = state && pending.get(state);
      if (!p || state !== cookieState) throw Object.assign(new Error('state'), { code: 'expired' });
      pending.delete(state);
      if (p.exp < now()) throw Object.assign(new Error('state'), { code: 'expired' });
      const res = await fetchImpl(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code: String(code || ''), client_id: clientId, client_secret: clientSecret, redirect_uri: p.redirectUri, grant_type: 'authorization_code', code_verifier: p.verifier }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw Object.assign(new Error(`token ${res.status}`), { code: 'google' });
      const claims = decodeIdToken((await res.json()).id_token);
      const ok = ISSUERS.has(claims.iss) && claims.aud === clientId && claims.nonce === p.nonce
        && Number(claims.exp) * 1000 > now() && (claims.email_verified === true || claims.email_verified === 'true');
      if (!ok) throw Object.assign(new Error('claims'), { code: 'google' });
      const email = String(claims.email || '').toLowerCase();
      if (!emails.has(email)) throw Object.assign(new Error(`not allowed: ${email}`), { code: 'denied', email });
      return email;
    },
  };
}
