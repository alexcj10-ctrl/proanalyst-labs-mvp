// Product identity is independent from deployment names and existing user-data keys.
export const BRAND = Object.freeze({
  name: 'ProAnalyst Tactics',
  parent: 'ProAnalyst Labs',
  endorsement: 'by ProAnalyst Labs',
  version: 'v1.1',
  publicUrl: 'https://proanalyst-tactics.vercel.app',
  legacyPublicUrl: 'https://proanalyst-labs-mvp.vercel.app',
  logoSrc: '/logo-proanalyst.png',
  logoAlt: 'Logo originale ProAnalyst Labs',
});

const publicHostnames = new Set([BRAND.publicUrl, BRAND.legacyPublicUrl].map((url) => new URL(url).hostname));

export function isPreviewHostname(hostname) {
  const normalized = String(hostname).toLowerCase();
  return /^proanalyst-(?:labs|tactics)-.+\.vercel\.app$/.test(normalized) && !publicHostnames.has(normalized);
}
