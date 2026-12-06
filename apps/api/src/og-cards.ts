import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { Resvg } from "@resvg/resvg-js";

import { CARD_WIDTH, cardProviderLogos } from "@bondedhq/shared/share-cards";

const require = createRequire(import.meta.url);
export const logos = cardProviderLogos((file) =>
  readFileSync(require.resolve(`@bondedhq/shared/assets/providers/${file}`), "utf8"),
);
let cachedFontFiles: string[] | undefined;

/** Static Geist Sans TTF files shipped by the `geist` package. */
function fontFiles(): string[] {
  if (cachedFontFiles) return cachedFontFiles;
  const fontsDir = join(dirname(require.resolve("geist/font")), "fonts");
  cachedFontFiles = [
    join(fontsDir, "geist-sans", "Geist-Regular.ttf"),
    join(fontsDir, "geist-sans", "Geist-Medium.ttf"),
    join(fontsDir, "geist-sans", "Geist-SemiBold.ttf"),
    join(fontsDir, "geist-sans", "Geist-Bold.ttf"),
  ];
  return cachedFontFiles;
}

/** Rasterizes a 1200x630 SVG card into a PNG buffer using bundled Geist fonts. */
export function svgToPng(svg: string): Uint8Array {
  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: CARD_WIDTH },
    font: {
      fontFiles: fontFiles(),
      loadSystemFonts: false,
      defaultFontFamily: "Geist",
    },
  });
  return resvg.render().asPng();
}
