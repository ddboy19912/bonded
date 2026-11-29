import type { ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/shadcn/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/shadcn/drawer";
import { cn } from "@/lib/utils";
import { useMediaQuery } from "./overlay";

/**
 * A modal on wide screens and a drawer from the bottom on phones (shadcn/ui's responsive dialog).
 * `locked` keeps it open until something in it closes it: for a secret that's shown once, or a
 * change that's still running.
 */
export function ResponsiveModal({
  open,
  onOpenChange,
  title,
  description,
  children,
  wide = false,
  locked = false,
  eyebrow,
  icon,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  /** Room for a table; "full" for code, up to the width of the window. */
  wide?: boolean | "full";
  locked?: boolean;
  /** A mono label above the title: where the modal belongs ("Payment gate"). */
  eyebrow?: ReactNode;
  /** A mark for what the modal makes: shown in a lit tile at the top, with a faint glow behind. */
  icon?: ReactNode;
}) {
  const desktop = useMediaQuery("(min-width: 768px)");
  if (desktop)
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          showCloseButton={!locked}
          className={cn(
            // The app's floating surface: the page's black, a thin white ring, a deep shadow.
            "flex max-h-[90vh] flex-col gap-0 overflow-hidden rounded-[22px] border-0 bg-paper p-0 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.14),0_40px_100px_-30px_rgb(0_0_0/0.9)]",
            icon &&
              "before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-56 before:bg-[radial-gradient(70%_100%_at_15%_0%,rgb(60_107_255/0.18),transparent_70%)]",
            wide === "full"
              ? "sm:max-w-[min(72rem,calc(100vw-4rem))]"
              : wide
                ? "sm:max-w-2xl"
                : "sm:max-w-lg",
          )}
          {...(locked
            ? {
                onEscapeKeyDown: (e) => e.preventDefault(),
                onInteractOutside: (e) => e.preventDefault(),
              }
            : {})}
        >
          <DialogHeader className="flex-row items-start gap-4 p-7 pb-6 pr-20 text-left">
            {icon && <ModalMark>{icon}</ModalMark>}
            <div className="flex min-w-0 flex-col gap-2">
              {eyebrow && <p className="eyebrow">{eyebrow}</p>}
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription className={description ? "" : "sr-only"}>
                {description ?? title}
              </DialogDescription>
            </div>
          </DialogHeader>
          <div className="min-h-0 overflow-y-auto px-7 pb-7">{children}</div>
        </DialogContent>
      </Dialog>
    );
  return (
    <Drawer open={open} onOpenChange={onOpenChange} dismissible={!locked}>
      <DrawerContent>
        <DrawerHeader>
          {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
          <DrawerTitle className="text-[26px] leading-[1.05] font-medium tracking-[-0.04em]">
            {title}
          </DrawerTitle>
          <DrawerDescription className={description ? "" : "sr-only"}>
            {description ?? title}
          </DrawerDescription>
        </DrawerHeader>
        <div className="min-h-0 overflow-y-auto px-5 pb-8">{children}</div>
      </DrawerContent>
    </Drawer>
  );
}

/** A modal's mark: its icon in a small tile lit from above, with a blue edge. */
function ModalMark({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden
      className="relative mt-0.5 grid size-11 shrink-0 place-items-center rounded-[14px] bg-[linear-gradient(180deg,rgb(60_107_255/0.28),rgb(60_107_255/0.06))] text-[#cfdaff] shadow-[inset_0_0_0_1px_rgb(157_181_255/0.35),0_8px_24px_-8px_rgb(60_107_255/0.55)] [&_svg]:size-5"
    >
      {children}
    </span>
  );
}

/** A modal's buttons: at its foot on the right, or stacked full width on phones. */
export function ModalActions({ children }: { children: ReactNode }) {
  return (
    <div className="mt-7 flex flex-col-reverse gap-2 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-end">
      {children}
    </div>
  );
}
