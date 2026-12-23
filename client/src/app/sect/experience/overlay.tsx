"use client";

/**
 * DOM overlays for /sect: intro title, section rail (desktop) and its compact phone version, the
 * Map button (the map itself is map-view.tsx), the "gathering" indicator for far jumps, the hover label, the Recentre button for a
 * view turned round, the graphics button, the page-view control, the home link and the debug HUD.
 * The content itself (panels, reader, page view) comes from ../content.
 *
 * The rails and the Map button are memoised: the page re-renders on every hold it passes, and they
 * only change with their own props.
 *
 * Everything here floats over the 3D scene, whose sky runs from dusk violet to near white: text
 * always sits on an ink plate (.sect-plate) and controls carry .sect-ctl for a focus ring that shows
 * on any background (sect.css).
 *
 * The Chinese dress stays out of the way here, as in Black Myth: Wukong's HUD: cloud curls on the
 * plates' corners, the places' names in the brush hand, the site's logo (the sun-and-moon seal) by the
 * owner's name, and the rail's
 * stops hung on a thread of brush ink (ornaments.tsx, sect.css). The intro's title is the loud one.
 */
import { forwardRef, memo, useEffect, useRef, useState } from "react";
import type { HotspotLabel } from "@/lib/sect/content";
import type { HoverNote } from "@/lib/sect/lore";
import type { TapLine } from "@/lib/sect/tap-line";
import { TIER_LABELS, type Tier } from "@/lib/sect/runtime";
import { BrushName, InkRing, SealStamp, SectLogo } from "../ornaments";
import { QualityPicker } from "../quality-picker";

export const IntroTitle = forwardRef<HTMLDivElement>(function IntroTitle(_, ref) {
  return (
    <div
      ref={ref}
      className="sect-intro pointer-events-none fixed inset-x-0 top-[13vh] z-10 flex flex-col items-center px-6 text-center md:top-[9vh]"
    >
      {/* 日月神教 in the brush hand on a pool of ink wash, the sect's seal pressed beside it. Four
          characters: smaller than the two of 明教 were, so the name keeps about the same weight. */}
      <div className="sect-intro-seal sect-ink flex flex-col items-center">
        <p className="sect-sealed sect-text-shadow text-[clamp(2.75rem,7.4vw,4.6rem)] leading-none text-[var(--sect-paper)]">
          <BrushName text="日月神教" even={0.1} />
          <SealStamp />
        </p>
        <p className="sect-plate mt-4 rounded-[2px] px-3 py-1.5 text-[0.75rem] uppercase tracking-[0.34em] text-[var(--sect-gold)]">
          Sun Moon Divine Sect
        </p>
      </div>
      <div className="sect-intro-hint fixed inset-x-0 bottom-[6vh] flex justify-center px-4">
        <div className="sect-plate flex max-w-[34rem] flex-col items-center rounded-[3px] px-4 py-2.5 text-center">
          <span className="text-[0.75rem] uppercase tracking-[0.3em] text-[var(--sect-paper)]">Scroll to ascend</span>
          {/* By the pointer, not the width: a tablet has no J and nothing to click with. */}
          <span className="mt-1 hidden text-[0.8125rem] text-[var(--sect-paper-soft)] md:inline pointer-coarse:hidden">
            or press J / K to fly between places, M for the map
          </span>
          {/* A finger gets its line at the first stop instead (LookHint). */}
          <span className="mt-1 text-[0.8125rem] leading-snug text-[var(--sect-paper-soft)] pointer-coarse:hidden">Touch things. They answer.</span>
          <svg className="sect-hint-arrow mt-2 text-[var(--sect-gold)]" width="14" height="18" viewBox="0 0 14 18" aria-hidden>
            <path d="M7 1v15M1 10l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.2" />
          </svg>
        </div>
      </div>
    </div>
  );
});

export interface RailStop {
  id: string;
  label: string;
  zh: string;
  /** What the stop shows on the main page ("Projects"). */
  section: string;
}

/**
 * The screens with the side rail (SectionRail): at least 768 px wide and 500 px tall. Every other
 * screen is a phone here (held upright, or on its side): the compact place row runs along the top,
 * and the HUD keeps to what fits there (TopLinks, the graphics button in the map, the look hint at
 * a stop). The rails' classes spell the same rule out for Tailwind.
 */
export const WIDE_HUD = "(min-width: 48rem) and (min-height: 31.25rem)";

/** What a rail button does now: open the reader of the place the camera holds at, or fly there. */
function railLabel(s: RailStop, on: boolean, atHold: boolean): string {
  return on && atHold ? `${s.label}, ${s.section}: open` : `Fly to ${s.label}, ${s.section}`;
}

/**
 * Screen readers hear where the camera arrived (the panel appears silently otherwise). Rendered by
 * both rails; only the one on screen for the viewport size is announced (the other is display:none).
 */
function Arrival({ stops, active, atHold }: { stops: RailStop[]; active: string | null; atHold: boolean }) {
  const s = atHold ? stops.find((x) => x.id === active) : undefined;
  const text = s ? `${s.label}, ${s.section}.` : "";
  return (
    <p className="sr-only" role="status" aria-live="polite">
      {text}
    </p>
  );
}

/**
 * Desktop: the eleven places down the right edge. A click flies there; a click on the place the
 * camera is already at opens its reader. Only on screens at least 500 px tall: on a phone on its side
 * the column ran down under the voice orb (a tap meant for the last places started a call), so short
 * screens get the compact row instead.
 */
export const SectionRail = memo(function SectionRail({
  stops,
  active,
  atHold,
  labelHidden = false,
  onJump,
}: {
  stops: RailStop[];
  active: string | null;
  /** The camera holds at a place (its panel names it): the active label hides unless hovered. */
  atHold: boolean;
  /**
   * Past the last place, looking at the moon (scroll-map.ts pastLastHold): the active label stays
   * off, as while the camera holds, so nothing sits over that view. Hover and focus still show it.
   */
  labelHidden?: boolean;
  onJump: (id: string) => void;
}) {
  // Only the diamonds (and a label while it shows) take the pointer: the hidden labels are up to
  // 380 px wide and would otherwise swallow clicks on a right-hand panel and on the scene.
  return (
    <nav
      aria-label="Places along the flight"
      className="pointer-events-none fixed right-4 top-1/2 z-20 hidden -translate-y-1/2 [@media(min-width:48rem)_and_(min-height:31.25rem)]:block"
    >
      <Arrival stops={stops} active={active} atHold={atHold} />
      <ol className="sect-rail-thread flex flex-col items-end gap-[0.3rem]">
        {stops.map((s, i) => {
          const on = s.id === active;
          const shown = on && !atHold && !labelHidden;
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => onJump(s.id)}
                aria-current={on ? "location" : undefined}
                aria-label={railLabel(s, on, atHold)}
                className="sect-ctl group pointer-events-none flex items-center gap-1.5 rounded-[3px] text-[0.72rem] uppercase tracking-[0.24em] text-[var(--sect-paper)]"
              >
                <span
                  className={`sect-plate whitespace-nowrap rounded-[2px] px-2.5 py-1 transition-opacity duration-300 ${shown ? "pointer-events-auto opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"}`}
                >
                  <span className="mr-2 text-[var(--sect-gold)]">{String(i + 1).padStart(2, "0")}</span>
                  {s.section}
                  <span className="ml-2 normal-case tracking-[0.06em] text-[var(--sect-paper-soft)]">{s.label}</span>
                  <BrushName text={s.zh} className="ml-2 text-[0.95rem] leading-none text-[var(--sect-gold)]" />
                </span>
                <span aria-hidden className="pointer-events-auto grid h-6 w-6 cursor-pointer place-items-center">
                  <span
                    className={`block h-2.5 w-2.5 rotate-45 border border-[var(--sect-gold)] shadow-[0_0_0_1px_rgba(14,12,20,0.6)] transition-colors group-hover:bg-[var(--sect-gold-soft)] group-focus-visible:!bg-[var(--sect-gold)] ${on ? "!bg-[var(--sect-gold)]" : "bg-[rgba(14,12,20,0.62)]"}`}
                  />
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
});

/**
 * Phones and short screens: a row of eleven diamonds under the top bar, with the current place's name
 * beneath. Its buttons narrow to 28 px on the smallest phones (320 px), so the row fits.
 *
 * The name shows only between stops. While the camera holds at one, the stop's panel names the place
 * twice already, and the name's spot goes to the look hint (LookHint). On a phone held upright the
 * voice panel covers the stop's panel during a call: there the name comes back (sect.css, by
 * data-hold), as the only place name on screen.
 */
export const CompactRail = memo(function CompactRail({
  stops,
  active,
  atHold = false,
  labelHidden = false,
  onJump,
}: {
  stops: RailStop[];
  active: string | null;
  /** The camera holds at the active place (a tap there opens its reader instead of flying). */
  atHold?: boolean;
  /**
   * The intro title is up: it already says where the visitor is, and on a phone the place's name
   * would sit over its characters. The name fades in once the title has gone.
   */
  labelHidden?: boolean;
  onJump: (id: string) => void;
}) {
  const cur = stops.find((s) => s.id === active);
  const hidden = labelHidden || atHold;
  return (
    <nav
      aria-label="Places along the flight"
      className="sect-rail-row pointer-events-none fixed inset-x-0 top-[3.85rem] z-20 flex flex-col items-center [@media(min-width:48rem)_and_(min-height:31.25rem)]:hidden"
    >
      <Arrival stops={stops} active={active} atHold={atHold} />
      <ol className="sect-rail-thread-h pointer-events-auto flex items-center">
        {stops.map((s) => {
          const on = s.id === active;
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => onJump(s.id)}
                aria-current={on ? "location" : undefined}
                aria-label={railLabel(s, on, atHold)}
                className="sect-ctl grid h-11 w-8 place-items-center rounded-[2px] [@media(max-width:340px)]:w-7"
              >
                <span
                  aria-hidden
                  className={`block h-2.5 w-2.5 rotate-45 border border-[var(--sect-gold)] shadow-[0_0_0_1px_rgba(14,12,20,0.6)] ${on ? "bg-[var(--sect-gold)]" : "bg-[rgba(14,12,20,0.62)]"}`}
                />
              </button>
            </li>
          );
        })}
      </ol>
      {cur && (
        <p
          aria-hidden
          data-hold={!labelHidden && atHold ? true : undefined}
          className={`sect-rail-place sect-plate rounded-[2px] px-2.5 py-0.5 text-[0.68rem] uppercase tracking-[0.22em] text-[var(--sect-paper)] transition-opacity duration-500 ${hidden ? "opacity-0" : "opacity-100"}`}
        >
          {cur.section} <BrushName text={cur.zh} className="ml-1 text-[0.9rem] leading-none text-[var(--sect-gold)]" />
        </p>
      )}
    </nav>
  );
});

export interface PlaceItem {
  id: string;
  label: string;
  area: string;
}

export interface PlaceGroup {
  id: string;
  section: string;
  items: PlaceItem[];
}

/**
 * The top bar's Map button (in the old Places button's place): opens the map of the sect
 * (map-view.tsx), which holds every place and item too. `onPrefetch`: the pointer or the focus came
 * to it, so the map's files can start loading before the click.
 *
 * `takesPickerFocus` (phones, where the graphics button is in the map): once the loading screen
 * goes, a focus left in its graphics picker comes here (it would drop to the page), as it goes to
 * the graphics button on wider screens.
 */
export const MapButton = memo(function MapButton({
  open,
  onOpen,
  onPrefetch,
  takesPickerFocus = false,
}: {
  open: boolean;
  onOpen: () => void;
  onPrefetch?: () => void;
  takesPickerFocus?: boolean;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (takesPickerFocus && document.activeElement?.closest(".sect-veil [data-sect-picker]")) ref.current?.focus({ preventScroll: true });
    // Once, on mount (as the loading screen goes).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <button
      ref={ref}
      type="button"
      data-sect-places
      onClick={onOpen}
      onPointerEnter={onPrefetch}
      onFocus={onPrefetch}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-keyshortcuts="M"
      className="sect-panel sect-plate sect-ctl relative flex min-h-11 items-center gap-2 rounded-[3px] px-3 text-[0.62rem] uppercase tracking-[0.2em] text-[var(--sect-paper)] hover:text-[var(--sect-gold)] md:min-h-10 md:px-4 md:text-[0.72rem] md:tracking-[0.26em] [@media(max-width:340px)]:px-2 [@media(max-width:340px)]:tracking-[0.12em]"
    >
      <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden className="shrink-0 text-[var(--sect-gold)]">
        <path d="M1.5 4.2L6 2.5L12 4.6L16.5 2.9V13.8L12 15.5L6 13.4L1.5 15.1Z" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
        <path d="M6 2.5V13.4M12 4.6V15.5" stroke="currentColor" strokeWidth="1.1" />
      </svg>
      Map
    </button>
  );
});

export interface QualityButtonProps {
  tier: Tier;
  recommended: Tier;
  onPick: (tier: Tier) => void;
}

/**
 * The graphics button: the loading screen's picker in a small popover. A pick that keeps the
 * textures applies at once and the popover stays open, so the visitor can compare; one that needs
 * other textures brings the loading screen back (sect-experience.tsx). Escape or a press outside
 * closes it, and the focus returns to the button.
 *
 * Where the side rail shows (WIDE_HUD), it sits in the sound toggle's place (sound-toggle.tsx), and
 * once the loading screen goes, a focus left in its picker comes here (it would drop to the page).
 * On phones it is not drawn there: the map's top row has it, left of the close button (map-view.tsx,
 * where an open menu takes the first Escape and the map stays), and the Map button takes that focus.
 * Visitors choose the graphics on the loading screen, and on a phone a change loads the scene again.
 */
export function QualityButton({ tier, recommended, onPick }: QualityButtonProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (document.activeElement?.closest(".sect-veil [data-sect-picker]")) buttonRef.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      // An open reader takes the first Escape.
      if (e.key !== "Escape" || document.querySelector(".sc-scrim, .sc-page")) return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    const down = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", down);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointerdown", down);
    };
  }, [open]);
  return (
    <div ref={rootRef} data-sect-quality className="pointer-events-auto relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Graphics: ${TIER_LABELS[tier]}`}
        aria-expanded={open}
        aria-controls="sect-quality"
        className="sect-panel sect-plate sect-ctl relative grid h-11 w-11 place-items-center rounded-[3px] text-[var(--sect-paper-soft)] transition-colors hover:text-[var(--sect-gold)] md:h-10 md:w-10"
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden className={open ? "text-[var(--sect-gold)]" : undefined}>
          <path d="M2.5 4.5h13M2.5 9h13M2.5 13.5h13" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          <g fill="rgb(18, 14, 24)" stroke="currentColor" strokeWidth="1.3">
            <circle cx="6" cy="4.5" r="1.75" />
            <circle cx="12" cy="9" r="1.75" />
            <circle cx="8" cy="13.5" r="1.75" />
          </g>
        </svg>
      </button>
      {/* Always in the document (hidden when closed), so aria-controls points at something. */}
      <div
        id="sect-quality"
        hidden={!open}
        className="sect-panel absolute right-0 top-12 w-[min(16rem,calc(100vw-1.5rem))] rounded-[3px] px-2 pb-2 pt-2.5"
        style={{ background: "var(--sect-panel-strong)" }}
      >
        {open && <QualityPicker tier={tier} recommended={recommended} onPick={onPick} layout="column" name="sect-quality-menu" />}
      </div>
    </div>
  );
}

/** A far jump is waiting for its area to load: an ink ring that turns, with the place's name. */
export function Gathering({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="sect-panel sect-plate pointer-events-none fixed left-1/2 top-[8.2rem] z-30 flex -translate-x-1/2 items-center gap-3 rounded-[3px] px-4 py-2 md:top-5"
    >
      <InkRing className="text-[0.875rem]" />
      <span className="text-[0.68rem] uppercase tracking-[0.26em] text-[var(--sect-paper)]">Loading {label}</span>
    </div>
  );
}

/** A short status line (a link that pointed at nothing here), with a close button. */
export function Notice({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="sect-panel sect-plate fixed left-1/2 top-[8.2rem] z-[60] flex w-[min(30rem,calc(100vw-2rem))] -translate-x-1/2 items-start gap-3 rounded-[3px] py-2 pl-4 pr-2 md:top-5"
    >
      <span className="flex-1 py-1 text-[0.8125rem] leading-snug text-[var(--sect-paper)]">{text}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="sect-ctl grid h-8 w-8 shrink-0 place-items-center rounded-[2px] text-[var(--sect-paper-soft)] hover:text-[var(--sect-gold)]"
      >
        <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden>
          <path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>
    </div>
  );
}

/**
 * The label over the hotspot under the pointer: its name, its Chinese name, and one line about it
 * (lib/sect/content.ts hotspotLabel), cut to two lines so it stays small. The scene moves it and
 * fades it (the page sets its transform and opacity directly, every frame). `note`: one quiet extra
 * line (lib/sect/lore.ts hoverNote), the Jin Yong reference the pointer is on when the hotspot holds
 * one (the gate's swords) or the hotspot's fixed note (the jade scroll's verses).
 */
export const HoverLabel = forwardRef<HTMLDivElement, { label: HotspotLabel | null; note?: HoverNote | null; tap?: TapLine | null }>(function HoverLabel(
  { label, note, tap },
  ref,
) {
  return (
    <div
      ref={ref}
      aria-hidden
      className="sect-panel sect-plate pointer-events-none fixed left-0 top-0 z-30 max-w-[min(18rem,calc(100vw-2rem))] rounded-[2px] px-3 py-1 transition-opacity duration-150"
      style={{ opacity: 0 }}
    >
      {label && (
        <>
          <p className="text-[0.68rem] uppercase tracking-[0.24em] text-[var(--sect-paper)]">
            {label.title}
            {label.zh && (
              <span lang="zh" className="sect-zh ml-2 normal-case tracking-[0.12em] text-[var(--sect-gold)]">
                {label.zh}
              </span>
            )}
          </p>
          {label.blurb && <p className="mb-0.5 line-clamp-2 text-[0.75rem] leading-snug text-[var(--sect-paper-soft)]">{label.blurb}</p>}
          {tap && (
            <p data-sect-tap className="mb-0.5 text-[0.75rem] leading-snug text-[var(--sect-paper-soft)]">
              <span className="text-[var(--sect-gold)]">{tap.does}</span>
              {tap.more && `, ${tap.more}`}
            </p>
          )}
          {note && (
            <p data-sect-note className="mb-0.5 break-keep text-[0.7rem] leading-snug text-[var(--sect-paper-soft)]">
              {note.zh && (
                <span lang="zh-Hant" className="sect-zh mr-1.5 tracking-[0.08em] text-[var(--sect-gold)]">
                  {note.zh}
                </span>
              )}
              {note.text}
              {note.novel && (
                <>
                  , from <cite className="italic">{note.novel}</cite>
                </>
              )}
            </p>
          )}
        </>
      )}
    </div>
  );
});

/** A screen rectangle in CSS pixels (a DOMRect fits). */
export interface ScreenBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Where the hover label goes, as the point its bottom centre sits on: over the anchor `at`, kept
 * `margin` px inside the window, and moved clear of the boxes in `avoid` (the content panel up at a
 * stop) by `gap` px when it would cover one. Of the four ways out (left of the box, right of it,
 * above, below), the shortest move that stays inside the window and clear of every box wins; when
 * none does, the label stays where it was (still inside the window).
 */
export function placeHoverLabel(
  at: readonly [number, number],
  label: { w: number; h: number },
  view: { w: number; h: number },
  avoid: readonly ScreenBox[] = [],
  margin = 8,
  gap = 12,
): [number, number] {
  const { w, h } = label;
  const minX = w / 2 + margin;
  const maxX = Math.max(view.w - w / 2 - margin, minX);
  const minY = h + margin;
  const maxY = Math.max(view.h - margin, minY);
  const clampX = (x: number) => Math.min(Math.max(x, minX), maxX);
  const clampY = (y: number) => Math.min(Math.max(y, minY), maxY);
  const x0 = clampX(at[0]);
  const y0 = clampY(at[1]);
  const hits = (x: number, y: number) =>
    avoid.some((b) => x - w / 2 < b.right + gap && x + w / 2 > b.left - gap && y - h < b.bottom + gap && y > b.top - gap);
  if (!hits(x0, y0)) return [x0, y0];
  let best: [number, number] | null = null;
  let bestD = Infinity;
  for (const b of avoid) {
    const ways: [number, number][] = [
      [b.left - gap - w / 2 - 0.5, y0],
      [b.right + gap + w / 2 + 0.5, y0],
      [x0, b.top - gap - 0.5],
      [x0, b.bottom + gap + h + 0.5],
    ];
    for (const [x, y] of ways) {
      if (x < minX || x > maxX || y < minY || y > maxY || hits(x, y)) continue;
      const d = Math.hypot(x - x0, y - y0);
      if (d < bestD) {
        bestD = d;
        best = [x, y];
      }
    }
  }
  return best ?? [x0, y0];
}

/**
 * Shown while the view is turned round (free look past 90 degrees): one tap swings it back to the
 * path's framing. Mostly for phones, which have no Escape key; on a desktop it names the key too.
 * Under the compact rail on phones, at the bottom centre on desktops.
 *
 * A keyboard user who presses it keeps it (and the focus) until they move on: it does not vanish
 * from under the focus as the view swings back, which would drop the focus to the top of the page.
 */
export function RecentreButton({ visible, onRecentre }: { visible: boolean; onRecentre: () => void }) {
  const [keyFocus, setKeyFocus] = useState(false);
  if (!visible && !keyFocus) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[8.2rem] z-30 flex justify-center md:bottom-6 md:top-auto">
      <button
        type="button"
        onClick={onRecentre}
        onFocus={(e) => setKeyFocus(focusVisible(e.currentTarget))}
        onBlur={() => setKeyFocus(false)}
        aria-label="Recentre the view"
        className="sect-panel sect-plate sect-ctl pointer-events-auto flex min-h-11 items-center gap-2 rounded-[3px] px-3 text-[0.62rem] uppercase tracking-[0.2em] text-[var(--sect-paper)] hover:text-[var(--sect-gold)] md:min-h-10 md:px-4 md:text-[0.72rem] md:tracking-[0.24em]"
      >
        <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden className="text-[var(--sect-gold)]">
          <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2v3.2h-3.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
        </svg>
        Recentre
        <span aria-hidden className="hidden normal-case tracking-[0.06em] text-[var(--sect-paper-soft)] md:inline">
          · Esc
        </span>
      </button>
    </div>
  );
}

/** The element has keyboard focus (a click or a tap does not count). */
function focusVisible(el: HTMLElement): boolean {
  try {
    return el.matches(":focus-visible");
  } catch {
    // An engine without :focus-visible: treat any focus as the keyboard's.
    return true;
  }
}

/**
 * Free look's one quiet hint, under the top-left plate on a wide screen. On a phone held upright it
 * takes the place name's spot under the place row, at a stop, where the name hides (CompactRail);
 * the page shows it there once the intro has gone, and during a voice call it steps away for the
 * name (sect.css). A touch screen is told to swipe: sideways, that turns the view toward items a
 * narrow screen leaves out. A phone in the new scene reads instead what to tap at this stop (`tap`). The page hides it after the first turn, or after a while
 * (lib/sect/look-hint.ts).
 */
export function LookHint({ visible, touch = false, tap = null }: { visible: boolean; touch?: boolean; tap?: string | null }) {
  return (
    <p
      aria-hidden
      className="sect-lookhint sect-plate pointer-events-none fixed left-1/2 top-[6.6rem] z-20 -translate-x-1/2 whitespace-nowrap rounded-[2px] px-2.5 py-1 text-[0.62rem] uppercase tracking-[0.24em] text-[var(--sect-paper-soft)] transition-opacity duration-500 md:left-5 md:top-[4.4rem] md:translate-x-0"
      style={{ opacity: visible ? 1 : 0 }}
    >
      {tap ?? (touch ? "Swipe to look around" : "Drag to look around")}
    </p>
  );
}

export const DebugHud = forwardRef<HTMLDivElement>(function DebugHud(_, ref) {
  return (
    <div
      ref={ref}
      className="pointer-events-none fixed left-3 top-24 z-40 whitespace-pre rounded-[3px] bg-black/60 px-3 py-2 font-mono text-[11px] leading-[1.45] text-[#d9f7e8]"
      data-sect-hud
    >
      debug
    </div>
  );
});

/**
 * Top-left, on an ink plate: whose portfolio this is, with the sect's seal pressed before the name
 * (a label: the sect is the whole site, so there is no main page to go back to), and the one-page
 * view of everything.
 *
 * Phones (every screen without the side rail, WIDE_HUD) keep only the seal and the name: the top
 * bar is the tightest strip there. "Read as page" stays as a skip link, out of sight until the
 * keyboard reaches it, then shown under the plate (sect.css .sect-toplinks-page); the map's All
 * places tab offers the page view instead, as do the loading screen and every reader's end. On a
 * phone on its side the domain hides too (screen readers still read it).
 */
export function TopLinks({ onReadAsPage }: { onReadAsPage: () => void }) {
  return (
    <header className="sect-toplinks fixed left-3 top-3 z-20 md:left-5 md:top-4">
      <div className="sect-panel sect-plate relative flex items-stretch rounded-[3px]">
        <p className="m-0 flex min-h-11 items-center gap-2.5 rounded-[2px] px-2.5 text-[var(--sect-paper)] md:min-h-10 md:px-4 [@media(max-width:340px)]:px-2">
          <SectLogo className="sect-toplinks-seal" />
          <span className="font-serif text-[1.05rem] leading-none tracking-[0.01em]">Bill Zhang</span>
          <span className="sr-only text-[0.68rem] uppercase tracking-[0.22em] text-[var(--sect-paper-soft)] [@media(min-width:48rem)_and_(min-height:31.25rem)]:not-sr-only">
            art3m1s.me
          </span>
        </p>
        <span aria-hidden className="sect-toplinks-rule sect-brushrule-v my-2" />
        <button
          type="button"
          onClick={onReadAsPage}
          className="sect-toplinks-page sect-ctl flex min-h-11 items-center rounded-[2px] px-2.5 text-[0.62rem] uppercase tracking-[0.14em] text-[var(--sect-paper)] hover:text-[var(--sect-gold)] md:min-h-10 md:px-4 md:text-[0.72rem] md:tracking-[0.24em] [@media(max-width:340px)]:px-2 [@media(max-width:340px)]:tracking-[0.06em]"
        >
          Read as page
        </button>
      </div>
    </header>
  );
}
