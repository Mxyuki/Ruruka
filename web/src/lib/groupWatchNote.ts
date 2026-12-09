/** Someone a group watch was seen with; AniList members are written « @name » in the note. */
export interface Partner {
  name: string;
  isOnAniList: boolean;
}

interface GroupWatchNote {
  partners: Partner[];
  /** What the viewer wrote after the group watch line, kept as is. */
  personalNote: string;
}

const linePrefix = 'Vu avec :';

// <-- La ligne commence la note et finit au premier point : la note perso peut suivre derrière -->
const groupWatchLine = /^\s*Vu avec\s*:\s*([^.\n]*)\.[ \t]*\n?/i;

/** Characters a name can't hold, since they end the list or separate its names. */
export const forbiddenNameCharacters = /[.,@\n]/;

const samePartner = (a: Partner, b: Partner) => a.isOnAniList === b.isOnAniList && a.name.toLowerCase() === b.name.toLowerCase();

export function parseGroupWatchNote(notes: string | null): GroupWatchNote {
  const text = notes ?? '';
  const match = text.match(groupWatchLine);
  if (!match) return { partners: [], personalNote: text };
  const partners = (match[1] ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part): Partner => (part.startsWith('@') ? { name: part.slice(1).trim(), isOnAniList: true } : { name: part, isOnAniList: false }))
    .filter((partner) => partner.name);
  return { partners: uniquePartners(partners), personalNote: text.slice(match[0].length) };
}

/** The whole note: the group watch line first (none without partners), then the personal note. */
export function writeGroupWatchNote({ partners, personalNote }: GroupWatchNote): string {
  const names = uniquePartners(partners).map((partner) => (partner.isOnAniList ? `@${partner.name}` : partner.name));
  if (!names.length) return personalNote;
  const line = `${linePrefix} ${names.join(', ')}.`;
  return personalNote.trim() ? `${line}\n${personalNote}` : line;
}

export function uniquePartners(partners: Partner[]): Partner[] {
  return partners.filter((partner, index) => partners.findIndex((other) => samePartner(other, partner)) === index);
}

export const partnerKey = (partner: Partner) => `${partner.isOnAniList ? '@' : ''}${partner.name.toLowerCase()}`;
