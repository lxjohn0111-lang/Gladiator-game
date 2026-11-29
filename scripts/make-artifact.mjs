// Turns dist-artifact/index.html into a page fragment for publishing as a claude.ai artifact.
import { readFileSync, writeFileSync } from 'node:fs';

const html = readFileSync('dist-artifact/index.html', 'utf8');
const js = html.match(/<script type="module"[^>]*src="\.\/(assets\/[^"]+\.js)"/)[1];
const css = html.match(/<link rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+\.css)"/)[1];
const body = html.match(/<body>([\s\S]*?)<script type="module"/) || html.match(/<body>([\s\S]*?)<\/body>/);
const content = body[1].trim();
const page = `<title>CLAMOR</title>
<meta name="description" content="First-person physics gladiator sword fighting: swing your blade with the mouse, win the crowd, survive the trials.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;700;900&family=Cinzel+Decorative:wght@700;900&family=IM+Fell+English:ital@0;1&display=swap">
<link rel="stylesheet" href="${css}">
<style>
  /* Full-screen game: one deliberate dark look in every theme. */
  :root { --ground: #0b0604; --ink: #efe3c8; color-scheme: dark; }
  html, body { height: 100%; }
  body { margin: 0; background: var(--ground); color: var(--ink); overflow: hidden;
    padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); }
</style>
${content}
<script type="module" src="${js}"></script>
`;
writeFileSync('dist-artifact/clamor.html', page);
console.log(JSON.stringify({ js, css }));
