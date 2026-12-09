export type Category = 'video' | 'audio' | 'docs' | 'archives' | 'programs' | 'other';
const categories: Record<Exclude<Category, 'other'>, string[]> = {
  video: ['mp4', 'webm', 'mkv', 'mov', 'avi', 'm4v'],
  audio: ['mp3', 'm4a', 'wav', 'ogg', 'flac', 'aac'],
  docs: ['pdf', 'txt', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'csv', 'epub'],
  archives: ['zip', '7z', 'rar', 'gz', 'tar', 'bz2', 'xz'],
  programs: ['exe', 'msi', 'dmg', 'pkg', 'deb', 'rpm', 'appimage'],
};
export function category(filename: string): Category {
  const extension = filename.toLowerCase().split('.').pop() ?? '';
  return (
    (Object.keys(categories) as Exclude<Category, 'other'>[]).find((key) =>
      categories[key].includes(extension),
    ) ?? 'other'
  );
}
