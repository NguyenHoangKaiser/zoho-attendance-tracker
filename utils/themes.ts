export interface SchemeColors {
  paper: string;
  panel: string;
  ink: string;
  red: string;
  green: string;
  yellow: string;
}

export interface Palette {
  light: SchemeColors;
  dark: SchemeColors;
}

export type ThemeMode = keyof Palette;

export const SCHEMES: Record<string, Palette> = {
  Gruvbox: {
    light: {
      paper: "#fbf1c7",
      panel: "#ebdbb2",
      ink: "#3c3836",
      red: "#9d0006",
      green: "#79740e",
      yellow: "#b57614",
    },
    dark: {
      paper: "#282828",
      panel: "#3c3836",
      ink: "#ebdbb2",
      red: "#fb4934",
      green: "#b8bb26",
      yellow: "#fabd2f",
    },
  },
  Catppuccin: {
    light: {
      paper: "#eff1f5",
      panel: "#e6e9ef",
      ink: "#4c4f69",
      red: "#d20f39",
      green: "#40a02b",
      yellow: "#df8e1d",
    },
    dark: {
      paper: "#1e1e2e",
      panel: "#313244",
      ink: "#cdd6f4",
      red: "#f38ba8",
      green: "#a6e3a1",
      yellow: "#f9e2af",
    },
  },
  Nord: {
    light: {
      paper: "#eceff4",
      panel: "#e5e9f0",
      ink: "#2e3440",
      red: "#bf616a",
      green: "#a3be8c",
      yellow: "#ebcb8b",
    },
    dark: {
      paper: "#2e3440",
      panel: "#3b4252",
      ink: "#eceff4",
      red: "#bf616a",
      green: "#a3be8c",
      yellow: "#ebcb8b",
    },
  },
  Dracula: {
    light: {
      paper: "#f8f8f2",
      panel: "#e6e6dc",
      ink: "#282a36",
      red: "#ff5555",
      green: "#50fa7b",
      yellow: "#f1fa8c",
    },
    dark: {
      paper: "#282a36",
      panel: "#44475a",
      ink: "#f8f8f2",
      red: "#ff5555",
      green: "#50fa7b",
      yellow: "#f1fa8c",
    },
  },
  Solarized: {
    light: {
      paper: "#fdf6e3",
      panel: "#eee8d5",
      ink: "#586e75",
      red: "#dc322f",
      green: "#859900",
      yellow: "#b58900",
    },
    dark: {
      paper: "#002b36",
      panel: "#073642",
      ink: "#839496",
      red: "#dc322f",
      green: "#859900",
      yellow: "#b58900",
    },
  },
  "Tokyo Night": {
    light: {
      paper: "#d5d6db",
      panel: "#cbccd1",
      ink: "#343b59",
      red: "#f52a65",
      green: "#587539",
      yellow: "#8c6c3e",
    },
    dark: {
      paper: "#1a1b26",
      panel: "#24283b",
      ink: "#c0caf5",
      red: "#f7768e",
      green: "#9ece6a",
      yellow: "#e0af68",
    },
  },
  Everforest: {
    light: {
      paper: "#fdf6e3",
      panel: "#efebd4",
      ink: "#5c6a72",
      red: "#f85552",
      green: "#8da101",
      yellow: "#dfa000",
    },
    dark: {
      paper: "#2d353b",
      panel: "#343f44",
      ink: "#d3c6aa",
      red: "#e67e80",
      green: "#a7c080",
      yellow: "#dbbc7f",
    },
  },
  "Rosé Pine": {
    light: {
      paper: "#faf4ed",
      panel: "#fffaf3",
      ink: "#575279",
      red: "#b4637a",
      green: "#286983",
      yellow: "#ea9d34",
    },
    dark: {
      paper: "#191724",
      panel: "#1f1d2e",
      ink: "#e0def4",
      red: "#eb6f92",
      green: "#31748f",
      yellow: "#f6c177",
    },
  },
  "One Dark": {
    light: {
      paper: "#fafafa",
      panel: "#eaeaeb",
      ink: "#383a42",
      red: "#e45649",
      green: "#50a14f",
      yellow: "#c18401",
    },
    dark: {
      paper: "#282c34",
      panel: "#21252b",
      ink: "#abb2bf",
      red: "#e06c75",
      green: "#98c379",
      yellow: "#e5c07b",
    },
  },
  Kanagawa: {
    light: {
      paper: "#f2ecbc",
      panel: "#dcd7ba",
      ink: "#1f1f28",
      red: "#c34043",
      green: "#76946a",
      yellow: "#c0a36e",
    },
    dark: {
      paper: "#1f1f28",
      panel: "#2a2a37",
      ink: "#dcd7ba",
      red: "#e82424",
      green: "#98bb6c",
      yellow: "#e6c384",
    },
  },
};

const COLOR_KEYS: (keyof SchemeColors)[] = ["paper", "panel", "ink", "red", "green", "yellow"];
const HEX_COLOR = /^#[\da-f]{6}$/i;

function isPalette(value: unknown): value is Palette {
  if (!value || typeof value !== "object") return false;
  return (["light", "dark"] as const).every((mode) => {
    const colors = (value as Record<string, unknown>)[mode];
    return (
      !!colors &&
      typeof colors === "object" &&
      COLOR_KEYS.every((key) => {
        const color = (colors as Record<string, unknown>)[key];
        return typeof color === "string" && HEX_COLOR.test(color);
      })
    );
  });
}

function channels(hex: string): number[] {
  return [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
}

function luminance(hex: string): number {
  const [red, green, blue] = channels(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}

export function contrastRatio(first: string, second: string): number {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function blend(from: string, to: string, amount: number): string {
  const start = channels(from);
  const end = channels(to);
  return `#${start
    .map((value, index) =>
      Math.round(value + (end[index]! - value) * amount)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

export function readableInk(
  ink: string,
  paper: string,
  panel: string,
  backgrounds: string[] = [],
): string {
  const minimumContrast = (color: string) =>
    Math.min(
      ...[paper, panel, ...backgrounds, blend(color, panel, 0.24)].map((background) =>
        contrastRatio(color, background),
      ),
    );
  if (minimumContrast(ink) >= 4.5) return ink;
  const target = minimumContrast("#000000") >= minimumContrast("#ffffff") ? "#000000" : "#ffffff";
  for (let step = 1; step <= 100; step++) {
    const candidate = blend(ink, target, step / 100);
    if (minimumContrast(candidate) >= 4.5) return candidate;
  }
  return target;
}

export function applyAppearance(
  root: HTMLElement,
  theme: ThemeMode,
  scheme: string,
  customScheme: unknown,
): void {
  const palette =
    scheme === "custom" && isPalette(customScheme)
      ? customScheme
      : (SCHEMES[scheme] ?? SCHEMES.Gruvbox!);
  const colors = palette[theme];
  for (const key of COLOR_KEYS) {
    root.style.setProperty(
      `--${key}`,
      key === "ink"
        ? readableInk(colors.ink, colors.paper, colors.panel, [
            blend(colors.red, colors.panel, 0.12),
            blend(colors.green, colors.panel, 0.18),
            blend(colors.yellow, colors.panel, 0.18),
          ])
        : colors[key],
    );
  }
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}
