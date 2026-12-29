/** How strong a button is while it cannot be pressed. */
export const DIMMED = 0.45;

/**
 * `color` at `DIMMED` of its own strength, for a button that dims its fill and border and not what
 * is on it (Zaki, Dec 29: the loader stays at full colour). Takes the forms the theme uses: #RRGGBB,
 * rgb(), rgba() and `transparent`.
 */
export function fade(color: string): string {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color);
  if (hex) return `rgba(${hex.slice(1).map((h) => parseInt(h, 16))}, ${DIMMED})`;
  const rgb = /^rgba?\(([^,]+),([^,]+),([^,)]+)(?:,([^)]+))?\)$/i.exec(color);
  if (!rgb) return color;
  const [r, g, b] = rgb.slice(1, 4).map((part) => part.trim());
  return `rgba(${r},${g},${b}, ${+(Number(rgb[4] ?? 1) * DIMMED).toFixed(3)})`;
}
