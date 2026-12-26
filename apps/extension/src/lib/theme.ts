/** Accent palette shared by collections & folders in the extension UI. */
export const ACCENT_COLORS = [
  '#96B49E',
  '#FFCEAB',
  '#FF847C',
  '#E84A5F',
  '#8AB4F8',
  '#C792EA',
  '#F6C177',
  '#7FDBCA',
] as const;

export const FOLDER_COLORS = ACCENT_COLORS;

export function colorLabel(hex: string): string {
  const labels: Record<string, string> = {
    '#96B49E': 'Sage',
    '#FFCEAB': 'Cream',
    '#FF847C': 'Coral',
    '#E84A5F': 'Raspberry',
    '#8AB4F8': 'Sky',
    '#C792EA': 'Lilac',
    '#F6C177': 'Amber',
    '#7FDBCA': 'Teal',
  };
  return labels[hex.toUpperCase()] ?? hex;
}
