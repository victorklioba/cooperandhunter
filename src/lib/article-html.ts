// Markdown-статті пишуть посилання від кореня сайту (/catalog/...). Тут додається BASE_PATH
// (на GitHub Pages /cooperandhunter) і lazy-завантаження для картинок у вже готовому HTML статті.
import { url } from './site';

export function articleHtml(html: string): string {
  return html
    .replace(/(<a\b[^>]*?\shref=")(\/(?!\/)[^"]*)"/g, (_, pre, href) => `${pre}${url(href)}"`)
    .replace(/<img\b([^>]*?)\ssrc="(\/(?!\/)[^"]*)"([^>]*)>/g, (_, a, src, b) => {
      const rest = `${a}${b}`;
      return `<img${a} src="${url(src)}"${b}${/\sloading=/.test(rest) ? '' : ' loading="lazy"'}${/\sdecoding=/.test(rest) ? '' : ' decoding="async"'}>`;
    });
}
