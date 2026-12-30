const maxLength = 80;

/** A title as Windows accepts it for a folder: "Kimetsu no Yaiba: Yuukaku-hen" → "Kimetsu no Yaiba - Yuukaku-hen". Can be empty. */
export function folderNameFrom(title: string): string {
  return title
    .replace(/\s*:\s+/g, ' - ')
    .replace(/[<>:"/\\|?*\p{Cc}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
    .replace(/[. ]+$/, '');
}
