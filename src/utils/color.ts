function channelToLinear(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function getRelativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return 0;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return 0;
  return 0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b);
}

function contrastRatio(l1: number, l2: number): number {
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

const INK_LUMINANCE = getRelativeLuminance('#11131A');
const WHITE_LUMINANCE = 1;

/**
 * Returns the highest-contrast ink color ('#11131A' or '#FFFFFF')
 * for a given 6-digit hex background color using WCAG relative luminance.
 */
export function getContrastInk(hex: string): '#11131A' | '#FFFFFF' {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const bgLum = getRelativeLuminance(hex);
  return contrastRatio(bgLum, INK_LUMINANCE) >= contrastRatio(bgLum, WHITE_LUMINANCE)
    ? '#11131A'
    : '#FFFFFF';
}
