/** Фото направлений, которые стоят на главной странице (public/home/programs). */
export const HOME_PROGRAM_IMAGES: { key: string; label: string; src: string; match: string[] }[] = [
  { key: 'music', label: 'Музыка', src: '/home/programs/music.png', match: ['music', 'musik', 'muzyka', 'muzika'] },
  { key: 'sport', label: 'Спорт', src: '/home/programs/sport.png', match: ['sport'] },
  { key: 'dance', label: 'Танцы', src: '/home/programs/dance.png', match: ['dance', 'tanz', 'tancy', 'tantsy'] },
  { key: 'language', label: 'Языки', src: '/home/programs/language.png', match: ['language', 'sprach', 'yazyk', 'iazyk'] },
  { key: 'it', label: 'IT', src: '/home/programs/it.png', match: ['it', 'programm', 'coding'] },
  { key: 'math', label: 'Математика', src: '/home/programs/matem.png', match: ['matem', 'math'] },
  { key: 'art', label: 'Искусство', src: '/home/programs/art.png', match: ['art', 'kunst', 'iskusstv', 'risov'] },
];

/** Фото с главной, подходящее программе по её адресу (slug). */
export function homeImageForSlug(slug?: string): string | undefined {
  const s = (slug || '').toLowerCase();
  if (!s) return undefined;
  const exact = HOME_PROGRAM_IMAGES.find((i) => i.match.includes(s));
  if (exact) return exact.src;
  const parts = s.split(/[-_]/);
  const byPart = HOME_PROGRAM_IMAGES.find((i) => i.match.some((m) => parts.includes(m)));
  if (byPart) return byPart.src;
  return HOME_PROGRAM_IMAGES.find((i) => i.match.some((m) => m.length > 3 && s.includes(m)))?.src;
}
