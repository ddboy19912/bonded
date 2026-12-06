import { useEffect, useRef, useState } from "react";
import { Check, Download, Image } from "lucide-react";
import { copyShareCardImage, downloadShareCardImage, type ShareCardData } from "../lib/share-card";
import { buttonClass } from "./ui";

type CopyState = "idle" | "busy" | "copied" | "downloaded" | "failed";

/**
 * Exports a clean 2x PNG benchmark/report card (with `app.bondedhq.xyz/index` in the corner)
 * straight to the clipboard for X or LinkedIn, with an automatic PNG download fallback and a
 * companion download button.
 */
export function CopyShareCardButton({
  card,
  size = "md",
}: {
  card: ShareCardData;
  size?: "sm" | "md";
}) {
  const [state, setState] = useState<CopyState>("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const flash = (next: Exclude<CopyState, "idle" | "busy">) => {
    clearTimeout(timer.current);
    setState(next);
    timer.current = setTimeout(() => setState("idle"), 2500);
  };

  const onCopy = async () => {
    clearTimeout(timer.current);
    setState("busy");
    flash(await copyShareCardImage(card));
  };

  const onDownload = async () => {
    clearTimeout(timer.current);
    setState("busy");
    flash((await downloadShareCardImage(card)) ? "downloaded" : "failed");
  };

  const label =
    state === "busy"
      ? "Rendering card…"
      : state === "copied"
        ? "Image copied"
        : state === "downloaded"
          ? "PNG saved"
          : state === "failed"
            ? "Could not export"
            : "Copy image for X / LinkedIn";

  const iconSize = size === "sm" ? "size-3.5" : "size-4";
  const downloadBox = size === "sm" ? "size-8" : "size-9";

  return (
    <span className="inline-flex items-center gap-1.5 print:hidden">
      <button
        type="button"
        disabled={state === "busy"}
        onClick={() => void onCopy()}
        className={`${buttonClass("secondary", size)} inline-flex items-center gap-2`}
      >
        {state === "copied" || state === "downloaded" ? (
          <Check aria-hidden className={`${iconSize} text-safe`} />
        ) : (
          <Image aria-hidden className={`${iconSize} text-muted`} />
        )}
        <span aria-live="polite">{label}</span>
      </button>
      <button
        type="button"
        disabled={state === "busy"}
        onClick={() => void onDownload()}
        aria-label="Download PNG card"
        title="Download PNG card"
        className={`inline-flex ${downloadBox} items-center justify-center rounded-full border border-line-strong text-muted transition hover:border-ink hover:text-ink disabled:opacity-50`}
      >
        <Download aria-hidden className={iconSize} />
      </button>
    </span>
  );
}
