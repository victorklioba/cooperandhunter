// Вхід в адмінку: користувачі з паролями (хеш scrypt) з оточення, сесії в пам'яті сервісу.
import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';

const KEYLEN = 32;
const SCRYPT = { N: 16384, r: 8, p: 1 };

/** Хеш пароля у форматі s1.<сіль>.<хеш> (base64url), для ADMIN_USERS. */
export function hashPassword(password, salt = randomBytes(16)) {
  return `s1.${salt.toString('base64url')}.${scryptSync(password, salt, KEYLEN, SCRYPT).toString('base64url')}`;
}

export function verifyPassword(password, stored) {
  const [v, salt, hash] = String(stored || '').split('.');
  if (v !== 's1' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64url');
  const actual = scryptSync(String(password), Buffer.from(salt, 'base64url'), KEYLEN, SCRYPT);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** ADMIN_USERS="viktor:s1.xxx.yyy,anna:s1.zzz.www" -> Map */
export function parseUsers(s) {
  const users = new Map();
  for (const part of String(s || '').split(',').map((x) => x.trim()).filter(Boolean)) {
    const i = part.indexOf(':');
    const login = part.slice(0, i).trim().toLowerCase();
    if (i > 0 && /^[a-z0-9._-]{2,32}$/.test(login)) users.set(login, part.slice(i + 1).trim());
  }
  return users;
}

// Хеш для порівняння, коли користувача немає: час відповіді однаковий, логіни не вгадати
const DUMMY = hashPassword('dummy-password-for-timing');

export function createAuth({ users, ttlMs = 12 * 3600_000, now = () => Date.now() }) {
  const sessions = new Map();
  const attempts = new Map(); // ip -> [часи невдалих спроб]
  const trusted = new Map(); // ip -> час останнього успішного входу
  const WINDOW = 15 * 60_000;
  const TRUST_MS = 30 * 24 * 3600_000;
  const MAX_PER_IP = 10;
  const MAX_TOTAL = 50;
  let total = [];

  const prune = (list) => list.filter((t) => now() - t < WINDOW);

  return {
    /**
     * Чи можна з цієї IP пробувати вхід: не більше 10 невдалих спроб за 15 хв з IP і 50 загалом.
     * Загальний ліміт не діє на IP, з якої за останні 30 днів уже входили: перебір паролів
     * з багатьох адрес не закриє адмінку для своїх.
     */
    allowed(ip) {
      total = prune(total);
      const list = prune(attempts.get(ip) || []);
      if (list.length) attempts.set(ip, list);
      else attempts.delete(ip);
      if (list.length >= MAX_PER_IP) return false;
      const t = trusted.get(ip);
      if (t !== undefined && now() - t < TRUST_MS) return true;
      return total.length < MAX_TOTAL;
    },
    login(login, password, ip) {
      const key = String(login || '').trim().toLowerCase();
      const stored = users.get(key);
      const ok = verifyPassword(password, stored ?? DUMMY) && stored !== undefined;
      if (!ok) {
        attempts.set(ip, [...(attempts.get(ip) || []), now()]);
        total.push(now());
        return null;
      }
      attempts.delete(ip);
      trusted.set(ip, now());
      // Прострочені сесії прибираємо, щоб пам'ять не росла
      for (const [k, v] of sessions) if (v.exp < now()) sessions.delete(k);
      const token = randomBytes(32).toString('base64url');
      sessions.set(token, { user: key, exp: now() + ttlMs });
      return token;
    },
    /** Сесія після входу через Google (email уже перевірено). label: ім'я для комітів без домену пошти. */
    startSession(user, label = user) {
      for (const [k, v] of sessions) if (v.exp < now()) sessions.delete(k);
      const token = randomBytes(32).toString('base64url');
      sessions.set(token, { user, label, exp: now() + ttlMs });
      return token;
    },
    session(token) {
      const s = token && sessions.get(token);
      if (!s) return null;
      if (s.exp < now()) { sessions.delete(token); return null; }
      return s;
    },
    logout(token) { sessions.delete(token); },
  };
}
