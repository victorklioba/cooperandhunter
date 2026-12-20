// Стара копія сайту на GitHub Pages (<owner>.github.io/<repo>/) переадресовує на справжній домен
// зі збереженням шляху: /cooperandhunter/catalog/x/ -> https://домен/catalog/x/.
// GitHub Pages віддає 404.html на будь-яку адресу, якої немає, тому вистачає index.html і 404.html.
// Виклик: node scripts/pages-redirect.mjs https://домен /<repo> <папка>
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [target, base = '', outDir = 'pages-redirect'] = process.argv.slice(2);
if (!/^https:\/\/[a-z0-9.-]+$/i.test(target ?? '')) {
  console.error('Потрібен домен: node scripts/pages-redirect.mjs https://домен /repo папка');
  process.exit(1);
}
const prefix = base.replace(/\/$/, '');

const page = `<!doctype html>
<html lang="uk">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex">
<title>Сайт переїхав: ${target.replace('https://', '')}</title>
<link rel="canonical" href="${target}/">
<script>
(function () {
  var p = location.pathname, pre = ${JSON.stringify(prefix)};
  if (pre && p.indexOf(pre) === 0) p = p.slice(pre.length);
  location.replace(${JSON.stringify(target)} + (p || '/') + location.search + location.hash);
})();
</script>
<meta http-equiv="refresh" content="0; url=${target}/">
</head>
<body>
<p>Сайт переїхав на <a href="${target}/">${target.replace('https://', '')}</a>.</p>
</body>
</html>
`;

await mkdir(outDir, { recursive: true });
await Promise.all(['index.html', '404.html'].map((f) => writeFile(join(outDir, f), page)));
await writeFile(join(outDir, '.nojekyll'), '');
console.log(`pages-redirect: ${outDir}/ -> ${target} (base ${prefix || '/'})`);
