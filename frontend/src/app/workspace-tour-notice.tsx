import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen, Sparkles, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  acknowledgeTour,
  shouldAnnounceTour,
} from "@/features/auth/onboarding";

const WHATS_NEW_ITEMS = [
  {
    icon: Sparkles,
    title: "Interactive 6-step Kiko tour",
    detail:
      "A quick animated walkthrough of consent-backed rosters, private drafts, publishing, and instructor-only PDF reports.",
  },
  {
    icon: BookOpen,
    title: "Updated Feature guide",
    detail:
      "Replay any tour step or check rules for pre-entry consent, 3-month post-semester retention, the AF indicator (4+ absences), and PDF sharing anytime.",
  },
  {
    icon: Star,
    title: "Optional 5-star feedback",
    detail:
      "Optionally rate your experience and send suggestions straight to John from Send feedback.",
  },
] as const;

export function WorkspaceTourNotice({ userId }: { userId: string }) {
  const [visible, setVisible] = useState(() => shouldAnnounceTour(userId));
  const [modalOpen, setModalOpen] = useState(() => shouldAnnounceTour(userId));
  const tourLink = useRef<HTMLAnchorElement>(null);

  if (!visible) return null;

  function acknowledge() {
    acknowledgeTour(userId);
    setModalOpen(false);
    setVisible(false);
  }

  return (
    <>
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent
          className="gap-5 sm:max-w-md"
          onOpenAutoFocus={(event) => {
            // Start on the primary action, not Dismiss.
            event.preventDefault();
            tourLink.current?.focus();
          }}
        >
          <DialogHeader className="gap-2.5">
            <div className="flex items-center gap-3">
              <img
                src="/mascot/kiko-hero.png"
                alt=""
                width={52}
                height={52}
                className="size-13 shrink-0 object-contain"
              />
              <div className="grid gap-1">
                <Badge variant="brand">What’s new</Badge>
                <DialogTitle>New updates in Beadles++</DialogTitle>
              </div>
            </div>
            <DialogDescription>
              Here’s what we just added since your last visit.
            </DialogDescription>
          </DialogHeader>

          <ul className="grid gap-2.5">
            {WHATS_NEW_ITEMS.map(({ icon: Icon, title, detail }) => (
              <li
                key={title}
                className="flex items-start gap-3 rounded-[var(--radius-inner)] border border-border-subtle bg-background/70 p-3"
              >
                <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-brand-tint text-brand-text">
                  <Icon aria-hidden="true" className="size-4" />
                </span>
                <div className="grid gap-0.5 text-sm">
                  <span className="font-semibold text-foreground">{title}</span>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    {detail}
                  </span>
                </div>
              </li>
            ))}
          </ul>

          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              onClick={acknowledge}
              className="text-muted-foreground"
            >
              Dismiss
            </Button>
            <Button asChild onClick={acknowledge}>
              <Link ref={tourLink} to="/" search={{ guide: true }}>
                <span>Take the tour</span>
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <aside
        aria-label="Feature announcement"
        className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-outer)] border border-primary/35 bg-brand-tint/35 px-4 py-3.5 shadow-raised sm:px-5"
      >
        <div className="flex min-w-0 items-center gap-3">
          <img
            src="/mascot/kiko-mark.png"
            alt=""
            width={32}
            height={32}
            className="size-8 shrink-0 rounded-[var(--radius-sm)] object-cover"
          />
          <div className="grid min-w-0 gap-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default" className="px-2 py-0.5 text-xs">
                New
              </Badge>
              <p className="text-sm font-semibold tracking-tight text-foreground">
                New: Take the Beadles++ tour
              </p>
            </div>
            <p className="text-xs text-muted-foreground">
              See the 6-step Kiko walkthrough, updated Feature guide, and optional 5-star feedback.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild size="sm">
            <Link to="/" search={{ guide: true }} onClick={acknowledge}>
              <span>Take the tour</span>
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={acknowledge}
            className="text-muted-foreground"
          >
            Dismiss
          </Button>
        </div>
      </aside>
    </>
  );
}
