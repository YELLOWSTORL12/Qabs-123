// Apply the tested navigation cleanup to the restored portal source.
import fs from 'node:fs';
const path = 'infrastructure/cloudflare/workers/qabs-digital-portal-staging/console-ui-packed.mjs';
let src = fs.readFileSync(path, 'utf8');
const m = src.match(/^export const JS=("(?:[^"\\]|\\.)*");/);
if (!m) throw Error('Unexpected module');
let js = JSON.parse(m[1]);
const from = js.indexOf('function y(){const t=v();');
const to = js.indexOf('function k(t){', from);
if (from < 0 || to < 0) throw Error('Store submenu not found');
js = js.slice(0, from) + 'function y(){}' + js.slice(to);
const removals = [
  "['/stores/manage','إدارة المتاجر الحالية','Manage existing stores'],",
  "['/stores/drafts','مسودات المتاجر','Store drafts'],",
  "addLink(tools,'/stores/manage',T('فتح متاجري الحالية','Open my existing stores'));"
];
for (const item of removals) {
  if (js.split(item).length !== 2) throw Error('Shortcut mismatch');
  js = js.replace(item, '');
}
fs.writeFileSync(path, src.replace(m[1], JSON.stringify(js)));
