import { useEffectEvent, useLayoutEffect, useRef } from "react";
import { driver, type Driver } from "driver.js";
import "driver.js/dist/driver.css";

const stops = [
  {
    element: "#lab-invoice",
    title: "Compare the two records",
    nextBtnText: "Run sample agent",
  },
  {
    element: "#lab-report",
    title: "Read the first run",
    nextBtnText: "Edit the agent",
  },
  {
    element: "#lab-policy",
    title: "Make one change",
    nextBtnText: "Run again",
  },
  {
    element: "#lab-comparison",
    title: "Compare your two runs",
    nextBtnText: "Finish tour",
  },
];

export function GuidedTour({
  index,
  busy,
  invalid,
  instruction,
  failed,
  onNext,
  onBack,
  onClose,
}: {
  index: number;
  busy: boolean;
  invalid: boolean;
  instruction: string;
  failed: boolean;
  onNext: () => void;
  onBack: () => void;
  onClose: () => void;
}) {
  const instance = useRef<Driver | null>(null);
  const next = useEffectEvent(() => {
    if (!busy && !invalid) onNext();
  });
  const back = useEffectEvent(() => {
    if (!busy) onBack();
  });
  const close = useEffectEvent(onClose);
  useLayoutEffect(() => {
    let mounted = true;
    const tour = driver({
      animate: false,
      overlayColor: "#18223a",
      overlayOpacity: 0.55,
      stagePadding: 7,
      stageRadius: 12,
      overlayClickBehavior: "none",
      popoverClass: "lab-coach",
      popoverOffset: 16,
      showProgress: true,
      progressText: "{{current}} of {{total}}",
      prevBtnText: "Back",
      closeBtnLabel: "Skip tour",
      onPopoverRender: ({ closeButton }) => {
        closeButton.textContent = "Skip";
      },
      onNextClick: () => next(),
      onPrevClick: () => back(),
      onDoneClick: () => close(),
      onDestroyed: () => {
        if (mounted) close();
      },
      steps: stops.map(({ element, ...popover }) => ({
        element,
        popover: { ...popover, doneBtnText: "Finish tour", side: "left", align: "center" },
      })),
    });
    instance.current = tour;
    return () => {
      mounted = false;
      tour.destroy();
      instance.current = null;
    };
  }, []);
  useLayoutEffect(() => {
    const tour = instance.current!;
    if (!tour.isActive()) tour.drive(index);
    else if (tour.getActiveIndex() !== index) tour.moveTo(index);
    const stop = stops[index]!;
    tour.updatePopover({
      showButtons: index === 0 ? ["next", "close"] : ["previous", "next", "close"],
      disableButtons: busy ? ["next", "previous"] : invalid ? ["next"] : [],
      description: failed
        ? "The run could not finish. Your edits are saved here. Try the run again."
        : instruction,
      nextBtnText: busy ? "Running…" : stop.nextBtnText,
    });
  }, [index, busy, invalid, failed, instruction]);
  return null;
}
