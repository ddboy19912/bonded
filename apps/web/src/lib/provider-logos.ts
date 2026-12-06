import claude from "@bondedhq/shared/assets/providers/claude.svg";
import deepseek from "@bondedhq/shared/assets/providers/deepseek.svg";
import meta from "@bondedhq/shared/assets/providers/meta.svg";
import qwen from "@bondedhq/shared/assets/providers/qwen.svg";
import zai from "@bondedhq/shared/assets/providers/zai.svg";

/**
 * Each model provider's mark (assets/providers/). Kept apart from the chart components so a page
 * can show the marks without loading the charting library.
 */
export const PROVIDER_LOGOS: Record<string, string> = {
  Meta: meta,
  DeepSeek: deepseek,
  "Z.ai": zai,
  Qwen: qwen,
  Anthropic: claude,
};

/**
 * One colour per provider, as Artificial Analysis does: each brand's own shade, tuned to read on the
 * near-black page. Z.ai's mark is black, so it is drawn light here; Qwen's violet is lifted a step.
 * Meta and DeepSeek are both blue in their branding, so the logo and name under every bar still
 * say which model it is; colour alone doesn't. A provider not listed takes the neutral grey.
 */
export const PROVIDER_COLORS: Record<string, string> = {
  Anthropic: "#e07a5a",
  Meta: "#1a8cff",
  DeepSeek: "#5b78ff",
  Qwen: "#7c5cf0",
  "Z.ai": "#e4e6ea",
};

export const providerColor = (provider: string) => PROVIDER_COLORS[provider] ?? "#8a8f9a";

/** Mixes two #rrggbb colours: `t` of the way from `a` to `b`. */
function mix(a: string, b: string, t: number): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
  return `#${[0, 1, 2]
    .map((i) =>
      Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** How light a #rrggbb colour is, 0 to 1. */
const lightness = (hex: string) =>
  [0, 1, 2].reduce(
    (n, i, _, a) => n + parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255 / a.length,
    0,
  );

/**
 * A colour for each model in its provider's brand, in the order given (newest first): the first
 * model of a provider takes the brand colour, the next ones shades of it, so models from one
 * provider are told apart on a chart while still reading as that provider. A shade goes lighter,
 * or darker for a brand colour that is already near white.
 */
export function modelColors(models: readonly { model: string; provider: string }[]) {
  const seen = new Map<string, number>();
  return new Map(
    models.map((m) => {
      const k = seen.get(m.provider) ?? 0;
      seen.set(m.provider, k + 1);
      const base = providerColor(m.provider);
      if (k === 0) return [m.model, base] as const;
      // Alternate lighter and darker, each step further out, so no two shades match. A brand
      // colour near white has no lighter side, so its shades only go darker.
      const light = lightness(base) > 0.75;
      const step = Math.ceil(k / 2);
      const toward = light || k % 2 === 0 ? "#07080a" : "#ffffff";
      const amount = light ? Math.min(0.2 + 0.15 * k, 0.8) : Math.min(0.25 + 0.2 * step, 0.8);
      return [m.model, mix(base, toward, amount)] as const;
    }),
  );
}
