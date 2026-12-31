type Rgb = [number, number, number];

function hexToRgb(hex: string): Rgb {
  return [1, 3, 5].map((index: number): number => Number.parseInt(hex.slice(index, index + 2), 16)) as Rgb;
}

function luminance(rgb: Rgb): number {
  const [red, green, blue] = rgb.map((channel: number): number => {
    const value = channel / 255;
    if (value <= 0.04045) return value / 12.92;
    const normalized = (value + 0.055) / 1.055;
    return normalized ** 2.4;
  });
  const redLum = red * 0.2126;
  const greenLum = green * 0.7152;
  const blueLum = blue * 0.0722;
  return redLum + greenLum + blueLum;
}

export function adjustCustomAccent(hex: string, surface: string, dark: boolean): string {
  const original = hexToRgb(hex);
  const surfaceLuminance = luminance(hexToRgb(surface));
  const endpoint = dark ? 255 : 0;
  for (let step = 0; step <= 100; step += 1) {
    const color = original.map((channel: number): number => Math.round(channel + (endpoint - channel) * step / 100)) as Rgb;
    const accentLuminance = luminance(color);
    if ((Math.max(accentLuminance, surfaceLuminance) + 0.05) /
        (Math.min(accentLuminance, surfaceLuminance) + 0.05) >= 4.5) {
      return "#" + color.map((channel: number): string => channel.toString(16).padStart(2, "0")).join("");
    }
  }
  return dark ? "#ffffff" : "#000000";
}

export const applyThemeAndAccent = (theme?: string, accent?: string): void => {
  const effectiveTheme = theme ?? localStorage.getItem("orb_theme") ?? "system";
  const effectiveAccent = accent ?? localStorage.getItem("accentTheme") ?? "sage";

  if (effectiveTheme === "system") {
    document.documentElement.removeAttribute("data-theme");
  } else {
    document.documentElement.setAttribute("data-theme", effectiveTheme);
  }

  const root = document.documentElement;
  const custom = /^#[0-9a-f]{6}$/i.test(effectiveAccent);
  root.setAttribute("data-accent", custom ? "custom" : effectiveAccent);
  root.style.removeProperty("--accent");
  root.style.removeProperty("--accent-contrast");
  const themeStyles = getComputedStyle(root);
  const dark = effectiveTheme === "dark" || (effectiveTheme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const contrast = themeStyles.getPropertyValue("--accent-contrast").trim();
  const hex = custom
    ? adjustCustomAccent(effectiveAccent, themeStyles.getPropertyValue("--surface-alt").trim(), dark)
    : themeStyles.getPropertyValue("--accent").trim();
  if (custom) {
    root.style.setProperty("--accent", hex);
    root.style.setProperty("--accent-contrast", contrast);
  }

  let metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (!metaThemeColor) {
    metaThemeColor = document.createElement("meta");
    metaThemeColor.setAttribute("name", "theme-color");
    document.head.appendChild(metaThemeColor);
  }
  metaThemeColor.setAttribute("content", hex);

  try {
    const win = window as unknown as {
      AndroidBridge?: { setStatusBarColor?: (color: string) => void };
    };
    if (win.AndroidBridge?.setStatusBarColor) {
      win.AndroidBridge.setStatusBarColor(hex);
    }
  } catch {
    // Ignore Android bridge error
  }
};
