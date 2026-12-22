import fs from 'node:fs';
import path from 'node:path';

const outArg = process.argv[2] || 'release-out/Realms-of-the-Ethnosphere.html';
const distDir = path.resolve('dist');
const assetsDir = path.join(distDir, 'assets');
const dataDir = path.join(distDir, 'data');

const htmlPath = path.join(distDir, 'index.html');
if (!fs.existsSync(htmlPath)) {
  throw new Error('dist/index.html not found. Run `npm run build` first.');
}

let html = fs.readFileSync(htmlPath, 'utf8');
const assetFiles = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : [];

const cssParts = assetFiles
  .filter((f) => f.endsWith('.css'))
  .sort()
  .map((f) => fs.readFileSync(path.join(assetsDir, f), 'utf8').replace(/<\/style/gi, '<\\/style'));

const jsParts = assetFiles
  .filter((f) => f.endsWith('.js'))
  .sort()
  .map((f) => fs.readFileSync(path.join(assetsDir, f), 'utf8').replace(/<\/script/gi, '<\\/script'));

const atlasRaw = fs.readFileSync(path.join(dataDir, 'atlas.json'), 'utf8').replace(/<\/script/gi, '<\\/script');
const gridRaw = fs.readFileSync(path.join(dataDir, 'world-grid.json'), 'utf8').replace(/<\/script/gi, '<\\/script');

// Strip external stylesheet and module script tags referencing ./assets/
html = html.replace(/<script\b[^>]*\bsrc=["']\.\/assets\/[^"']+["'][^>]*><\/script>\s*/gi, '');
html = html.replace(/<link\b[^>]*\bhref=["']\.\/assets\/[^"']+["'][^>]*>\s*/gi, '');

const styleBlock = `<style>\n${cssParts.join('\n')}\n</style>\n`;
const dataAndAppBlock =
  `<script>window.__EMBEDDED_ATLAS__=${atlasRaw};window.__EMBEDDED_GRID__=${gridRaw};</script>\n` +
  `<script>\n${jsParts.join('\n')}\n</script>\n`;

const headCloseIdx = html.lastIndexOf('</head>');
if (headCloseIdx === -1) throw new Error('Missing </head> in dist/index.html');
html = html.slice(0, headCloseIdx) + styleBlock + html.slice(headCloseIdx);

const bodyCloseIdx = html.lastIndexOf('</body>');
if (bodyCloseIdx === -1) throw new Error('Missing </body> in dist/index.html');
html = html.slice(0, bodyCloseIdx) + dataAndAppBlock + html.slice(bodyCloseIdx);

const outPath = path.resolve(outArg);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html, 'utf8');

const mb = (Buffer.byteLength(html, 'utf8') / (1024 * 1024)).toFixed(2);
console.log(`Single-file HTML built: ${outPath} (${mb} MB)`);
