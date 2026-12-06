import {
  cardProviderLogos,
  CARD_WIDTH,
  CARD_HEIGHT,
  modelCardData,
  indexCardData,
  reportCardData,
  renderModelOgSvg,
  renderIndexOverviewOgSvg,
  renderReportOgSvg,
} from "@bondedhq/shared/share-cards";
import type { RunRecord } from "./api";
import type { PreviewWorld } from "./byoa-api";

const providerFiles = import.meta.glob<string>("./*.svg", {
  base: "../../../../packages/shared/assets/providers",
  eager: true,
  query: "?raw",
  import: "default",
});
const logos = cardProviderLogos((file) => providerFiles[`./${file}`]!);

export interface ShareCardData {
  fileName: string;
  svg: () => string;
}

export function modelShareCard(...args: Parameters<typeof modelCardData>): ShareCardData {
  const data = modelCardData(...args);
  return { fileName: `bonded-index-${data.slug}`, svg: () => renderModelOgSvg(data, logos) };
}

export function indexShareCard(
  ...[entries, scored, unscored, view, updatedAt]: Parameters<typeof indexCardData>
): ShareCardData {
  const data = indexCardData(entries, scored, unscored, view, updatedAt);
  return {
    fileName: `bonded-index-${view.toLowerCase()}`,
    svg: () => renderIndexOverviewOgSvg(data, logos),
  };
}

export function reportShareCard(
  run: RunRecord,
  world: PreviewWorld = "vault",
): ShareCardData | null {
  const data = reportCardData(world, run.created_at, run.report);
  if (!data) return null;
  const prefix = world === "brokerage" ? "bonded-stock-report" : "bonded-report";
  return {
    fileName: `${prefix}-${run.created_at.slice(0, 10)}`,
    svg: () => renderReportOgSvg(data),
  };
}

/** Embed the app font in the SVG image document so export works without locally installed fonts. */
export async function renderShareCardPng(card: ShareCardData): Promise<Blob> {
  const { default: font } =
    await import("@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?inline");
  const svg = card
    .svg()
    .replace(
      "</svg>",
      `<style>@font-face{font-family:Geist;src:url('${font}') format('woff2');font-weight:100 900}</style></svg>`,
    );
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = CARD_WIDTH * 2;
  canvas.height = CARD_HEIGHT * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context is unavailable");
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Failed to encode PNG"))),
      "image/png",
    ),
  );
}

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${fileName}.png`;
  document.body.appendChild(a);
  try {
    a.click();
  } finally {
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export async function copyShareCardImage(
  card: ShareCardData,
): Promise<"copied" | "downloaded" | "failed"> {
  const png = renderShareCardPng(card);
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      // WebKit requires write() during the click. The item can resolve after PNG encoding.
      await Promise.all([
        navigator.clipboard.write([new ClipboardItem({ "image/png": png })]),
        png,
      ]);
      return "copied";
    }
  } catch {
    // Use the same render for the fallback when clipboard access is denied.
  }
  try {
    triggerDownload(await png, card.fileName);
    return "downloaded";
  } catch {
    return "failed";
  }
}

export async function downloadShareCardImage(card: ShareCardData): Promise<boolean> {
  try {
    triggerDownload(await renderShareCardPng(card), card.fileName);
    return true;
  } catch {
    return false;
  }
}
