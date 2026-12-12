import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { BRAND, isPreviewHostname } from '../src/brand.js';

test('Tactics and its parent brand remain distinct across both public origins and document metadata', () => {
  assert.equal(BRAND.name, 'ProAnalyst Tactics');
  assert.equal(BRAND.parent, 'ProAnalyst Labs');
  for (const origin of [BRAND.publicUrl, BRAND.legacyPublicUrl]) assert.equal(isPreviewHostname(new URL(origin).hostname), false);
  assert.equal(isPreviewHostname('proanalyst-labs-preview-alejandros-projects-a7058275.vercel.app'), true);
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<html lang="it">/);
  assert.match(html, /<title>ProAnalyst Tactics/);
  assert.ok(html.includes(`rel="canonical" href="${BRAND.publicUrl}/"`));
  assert.match(html, /name="application-name" content="ProAnalyst Tactics"/);
  assert.doesNotMatch(html, /vite\.svg/);
});

test('original logo, introduction and parent-brand whitepaper are preserved byte for byte', () => {
  for (const [name, expected] of Object.entries({
    'logo-proanalyst.png': 'e3a93f764aa5946863d3d6af8342cc70d5c15ee6618279a5233bcefe0feca648',
    'intro.mp4': '1e371d4c10f1a86130e473dc0f37b11602586ffea0e2bf201fe27c5a29347a5b',
    'ProAnalystLabs_Whitepaper.pdf': 'f1a3b3bbf32d737b5dad0a9e7d57f15798656effcc85f366fe6658617204536c',
  })) assert.equal(createHash('sha256').update(readFileSync(new URL(`../public/${name}`, import.meta.url))).digest('hex'), expected, name);
});
