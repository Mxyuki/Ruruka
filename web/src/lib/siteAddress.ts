// <-- Aucun site n'est fourni avec l'appli : chaque adresse vient des réglages, telle que l'utilisateur l'a tapée -->

/** A site typed in Settings as a base URL ("monsite.org/" becomes "https://monsite.org"); null when none is set. */
export function siteBase(rawSite: string): string | null {
  const site = rawSite.trim().replace(/\/+$/, '');
  if (!site) return null;
  return /^https?:\/\//i.test(site) ? site : `https://${site}`;
}

/** The site's name as shown in button titles ("monsite.org"). */
export const siteName = (site: string) => site.replace(/^https?:\/\//i, '');

/** The same site under a subdomain ("uploads" turns https://monsite.org into https://uploads.monsite.org); null for an unusable address. */
export function withSubdomain(site: string, subdomain: string): string | null {
  if (!URL.canParse(site)) return null;
  const url = new URL(site);
  if (!url.hostname.startsWith(`${subdomain}.`)) url.hostname = `${subdomain}.${url.hostname}`;
  return url.origin;
}

// <-- Le site dont Ruruka sait expliquer les filtres n'est nommé nulle part : on le reconnaît à l'empreinte de son domaine -->
const explainedSiteFingerprint = 0xe4fb9320;

/** 32-bit FNV-1a hash. */
function fingerprint(text: string): number {
  let hash = 0x811c9dc5;
  for (const character of text) hash = Math.imul(hash ^ character.charCodeAt(0), 0x01000193) >>> 0;
  return hash;
}

/** Whether Settings can explain the search filters of this site; every site has its own. */
export function hasExplainedFilters(site: string): boolean {
  return URL.canParse(site) && fingerprint(new URL(site).hostname.replace(/^www\./, '')) === explainedSiteFingerprint;
}
