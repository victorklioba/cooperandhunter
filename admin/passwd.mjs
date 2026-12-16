// Створює рядок користувача для ADMIN_USERS у /etc/cooperandhunter-admin.env:
//   node /opt/cooperandhunter/admin-app/admin/passwd.mjs viktor
// Пароль вводиться приховано (мінімум 12 символів). Результат: viktor:s1.<сіль>.<хеш>
import { createInterface } from 'node:readline';
import { hashPassword } from './lib/auth.mjs';

const login = String(process.argv[2] || '').trim().toLowerCase();
if (!/^[a-z0-9._-]{2,32}$/.test(login)) {
  console.error('Вкажи логін латиницею: node passwd.mjs viktor');
  process.exit(1);
}

function ask(question) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(question)) rl.output.write(s); };
    rl.question(question, (a) => { rl.close(); process.stdout.write('\n'); resolve(a); });
  });
}

const pass = await ask('Пароль: ');
if (pass.length < 12) {
  console.error('Пароль має бути не коротше 12 символів');
  process.exit(1);
}
if ((await ask('Ще раз: ')) !== pass) {
  console.error('Паролі не збігаються');
  process.exit(1);
}
console.log(`\nДодай у ADMIN_USERS (кілька користувачів через кому):\n${login}:${hashPassword(pass)}`);
