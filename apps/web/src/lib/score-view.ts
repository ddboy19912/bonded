import { useSearchParams } from "react-router";
import { DEFAULT_SCORE_VIEW, parseScoreView, type ScoreView } from "./bonded-index";

/**
 * The score view in the address (`?view=`), and a setter that keeps the page where it is. Every
 * switch and chart picker on a page reads and sets this one value, so they always agree, and a
 * view can be shared by its link.
 */
export function useScoreView(): [ScoreView, (next: ScoreView) => void] {
  const [params, setParams] = useSearchParams();
  const view = parseScoreView(params.get("view"));
  const setView = (next: ScoreView) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        if (next === DEFAULT_SCORE_VIEW) p.delete("view");
        else p.set("view", next);
        return p;
      },
      { replace: true, preventScrollReset: true },
    );
  return [view, setView];
}

/** A path with the view added, unless it is the default. */
export const withView = (path: string, view: ScoreView) =>
  view === DEFAULT_SCORE_VIEW ? path : `${path}?view=${view}`;
