/** Central color tokens and helpers for canvas, SVG, and print preview rendering. */

export const DEFAULT_ACCENT_HEX = "#3d7250";
export const CANVAS_WHITE = "#ffffff";
export const PREVIEW_FALLBACK_INK = "#1a1a1a";
export const GALLERY_ICON_INK = "#241e1b";

export const COURSE_PLACEHOLDER_GRADIENTS: Record<string, string> = {
  breakfast: "linear-gradient(135deg, #f7d794 0%, #e17055 100%)",
  dessert: "linear-gradient(135deg, #f8a5c2 0%, #e77f67 100%)",
  drink: "linear-gradient(135deg, #74b9ff 0%, #0984e3 100%)",
  soup: "linear-gradient(135deg, #fab1a0 0%, #e17055 100%)",
  pasta: "linear-gradient(135deg, #ffeaa7 0%, #fdcb6e 100%)",
  default: "linear-gradient(135deg, #dfe6e9 0%, #b2bec3 100%)"
};

export interface CourseSvgColors {
  gradientStart: string;
  gradientEnd: string;
  stroke: string;
  titleFill: string;
  subtitleFill: string;
}

export const COURSE_SVG_PALETTES: Record<string, CourseSvgColors> = {
  breakfast: {
    gradientStart: "hsl(35, 75%, 55%)",
    gradientEnd: "hsl(20, 65%, 45%)",
    stroke: "rgba(255,255,255,0.7)",
    titleFill: "rgba(255,255,255,0.95)",
    subtitleFill: "rgba(255,255,255,0.7)"
  },
  dessert: {
    gradientStart: "hsl(340, 55%, 50%)",
    gradientEnd: "hsl(320, 45%, 35%)",
    stroke: "rgba(255,255,255,0.7)",
    titleFill: "rgba(255,255,255,0.95)",
    subtitleFill: "rgba(255,255,255,0.7)"
  },
  soup: {
    gradientStart: "hsl(150, 40%, 40%)",
    gradientEnd: "hsl(165, 35%, 28%)",
    stroke: "rgba(255,255,255,0.7)",
    titleFill: "rgba(255,255,255,0.95)",
    subtitleFill: "rgba(255,255,255,0.7)"
  },
  drink: {
    gradientStart: "hsl(200, 60%, 45%)",
    gradientEnd: "hsl(215, 50%, 32%)",
    stroke: "rgba(255,255,255,0.7)",
    titleFill: "rgba(255,255,255,0.95)",
    subtitleFill: "rgba(255,255,255,0.7)"
  },
  default: {
    gradientStart: "hsl(18, 55%, 52%)",
    gradientEnd: "hsl(28, 45%, 35%)",
    stroke: "rgba(255,255,255,0.7)",
    titleFill: "rgba(255,255,255,0.95)",
    subtitleFill: "rgba(255,255,255,0.7)"
  }
};

/** Converts normalized [0, 1] RGB channels to a CSS rgb(...) string. */
export function rgbChannelCss(red: number, green: number, blue: number): string {
  return `rgb(${Math.round(red * 255)}, ${Math.round(green * 255)}, ${Math.round(blue * 255)})`;
}
