import assert from "node:assert/strict";
import test from "node:test";
import { applyAppearance, contrastRatio, readableInk, SCHEMES } from "../utils/themes.ts";

function blend(from, to, amount) {
  return `#${[1, 3, 5]
    .map((index) => {
      const a = parseInt(from.slice(index, index + 2), 16);
      const b = parseInt(to.slice(index, index + 2), 16);
      return Math.round(a * amount + b * (1 - amount))
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;
}

test("every built-in scheme has readable text on surfaces and calendar states", () => {
  for (const [name, palette] of Object.entries(SCHEMES)) {
    for (const [mode, colors] of Object.entries(palette)) {
      const backgrounds = [
        blend(colors.red, colors.panel, 0.12),
        blend(colors.green, colors.panel, 0.18),
        blend(colors.yellow, colors.panel, 0.18),
      ];
      const ink = readableInk(colors.ink, colors.paper, colors.panel, backgrounds);
      for (const background of [
        colors.paper,
        colors.panel,
        ...backgrounds,
        blend(ink, colors.panel, 0.24),
      ]) {
        assert.ok(
          contrastRatio(ink, background) >= 4.5,
          `${name} ${mode}: ${ink} on ${background}`,
        );
      }
    }
  }
});

test("appearance applies the selected custom colors and theme", () => {
  const properties = new Map();
  const root = {
    dataset: {},
    style: {
      setProperty(name, value) {
        properties.set(name, value);
      },
    },
  };
  const custom = {
    light: { ...SCHEMES.Gruvbox.light, green: "#123456" },
    dark: { ...SCHEMES.Gruvbox.dark, green: "#abcdef" },
  };
  applyAppearance(root, "dark", "custom", custom);
  assert.equal(properties.get("--green"), "#abcdef");
  assert.equal(root.dataset.theme, "dark");
  assert.equal(root.style.colorScheme, "dark");
});
