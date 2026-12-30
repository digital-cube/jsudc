// Linked planners (R7): what the planners under one `<UdcPlannerLink>` share, and how they are kept
// on the same days. No markup and no React state: a store each planner joins when it mounts,
// tells what it has on every commit, and reads back what holds for all.
//
// Three rules carry it:
//   - The LEADER is the first planner in document order among those mounted, not the first whose
//     view arrived: two data views load at their own pace. Its view sets the strip.
//   - The shared position is a DAY — the window's first day plus `scrollLeft` over the column's
//     width — never px. A planner that joins, or whose window grew at the left, is put on that
//     day, so nothing adds up twice whatever order the commits and scroll events come in.
//   - A planner that scrolled writes the others in its own scroll event, which the browser fires
//     before it paints that frame. Each write is read back: a scroll event at the position the
//     link wrote is its echo and goes nowhere, so the planner under the user's fingers is never
//     written to and its momentum runs on.
import type { PlannerOptions, PlannerPreset } from "@jsudc/core";
import { createContext, useContext, useSyncExternalStore } from "react";
import { type CivilDay, daysBetween } from "../time/zoned.js";
import { isPlannerDevelopment } from "./devWarn.js";
import type { PlannerHostOptions } from "./host.js";
import { type PlannerDayRange, type PlannerExtent, plannerWindow, windowLast } from "./model.js";
import { watchRowHeadToken, writeRowHead } from "./rowHead.js";
import type { ScrollFrameController } from "./scrollController.js";
import type { PlannerUrl } from "./usePlannerUrl.js";

/** The view's options that make the strip: the leader's hold for every linked planner. */
export type PlannerStrip = Pick<
  PlannerOptions,
  "weeks" | "weeks_before" | "week_starts_on" | "today_offset_days" | "load_weeks" | "day_width"
>;
const STRIP_OPTIONS = [
  "weeks",
  "weeks_before",
  "week_starts_on",
  "today_offset_days",
  "load_weeks",
  "day_width",
] as const satisfies readonly (keyof PlannerStrip)[];

/** The Day's days: the first, and how many. */
export interface PlannerLinkDays {
  first: CivilDay;
  days: number;
}

/** What a planner tells the link on every commit: plain data, compared by value. */
export interface PlannerLinkInput {
  collection: string;
  strip: PlannerStrip;
  /** Its view's presets. */
  presets: readonly PlannerPreset[];
  today: CivilDay;
  timeZone: string;
  /** What its own URL state says. */
  url: { preset: PlannerPreset } & PlannerLinkDays;
  /** The host's `preset` (one of the view's), `dayRange` and `focusRange`; `null`: not given. */
  preset: PlannerPreset | null;
  dayRange: PlannerLinkDays | null;
  /** The host has `onDayRangeChange`. */
  dayRangeHandled: boolean;
  focusRange: PlannerDayRange | null;
  /** The host's `rowHeadWidth`, and whether it gives `rowHeadResize`. */
  rowHeadWidth: number | null;
  rowHeadResize: boolean;
}

/** A planner's live parts, read when they are needed. */
export interface PlannerLinkPort {
  root(): HTMLElement | null;
  controller(): ScrollFrameController | null;
  host(): PlannerHostOptions | undefined;
  url(): PlannerUrl;
  /** The row heads were dragged in another one: keep that width (`null`: none) if it is yours to. */
  adoptRowHead(px: number | null): void;
}

/** A width set over a planner's token: its host's, or its own (dragged, or the token's limited). */
export interface PlannerLinkRowHead {
  px: number;
  controlled: boolean;
}

/** The strip a planner has in the DOM after a commit. */
export interface PlannerLinkCommit {
  /** Which strip it is: the Week's, or the Day on these days. Only equal ones scroll together. */
  strip: string;
  first: CivilDay;
  /** The column the strip opens at. */
  open: number;
  /** The `openSeq` of the view it was drawn from. */
  openSeq: number;
}

/** What holds for every linked planner. A new object whenever any of it changes. */
export interface PlannerLinkView {
  strip: PlannerStrip;
  extent: PlannerExtent;
  /** Goes up when the strip is to open again, at its opening column. */
  openSeq: number;
  /** The leader's today: one today line for all. */
  today: CivilDay;
  /** The leader's presets: what a follower's switch may offer at most. */
  presets: readonly PlannerPreset[];
  preset: PlannerPreset;
  presetControlled: boolean;
  range: PlannerLinkDays;
  rangeControlled: boolean;
  /** Some planner's host hears `onDayRangeChange`. */
  rangeHandled: boolean;
  focusRange: PlannerDayRange | null;
}

export interface PlannerLinkMember {
  readonly port: PlannerLinkPort;
  input: PlannerLinkInput;
  controller: ScrollFrameController | null;
  /** Its strip as last committed; `null` until it has drawn the shared one. */
  at: { strip: string; first: number; open: number; openSeq: number } | null;
  /** The last `scrollLeft` known of it: written by the link, or seen in a scroll event. */
  known: number;
  /** It was laid out when last looked at (not in a hidden tab). */
  laidOut: boolean;
  /** Its own token's row heads' width (px), before the shared one; `null`: not measured yet. */
  rowHead: number | null;
  /** The width set over it (`rowHeadWidth`, a dragged one); `null`: none in force. */
  rowHeadSet: PlannerLinkRowHead | null;
  unbind: (() => void) | null;
}

const EPOCH: CivilDay = { y: 1970, m: 1, d: 1 };
const dayNumber = (d: CivilDay) => daysBetween(EPOCH, d);
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
const NO_EXTENT: PlannerExtent = { before: 0, after: 0 };
/** How long (ms) after the last resize the planners' boxes are compared. */
const BOX_CHECK_MS = 500;

export class PlannerLinkStore {
  /** In document order: the first is the leader. */
  private members: PlannerLinkMember[] = [];
  private view: PlannerLinkView | null = null;
  private listeners = new Set<() => void>();
  private strip: PlannerStrip | null = null;
  private extent: PlannerExtent = NO_EXTENT;
  private openSeq = 0;
  /** The leader's URL state; kept as it was shown when the planner that said it leaves. */
  private url: PlannerLinkInput["url"] | null = null;
  /** The strip has been on screen: from now on a new leader does not simply open it again. */
  private shown = false;
  /** The row heads' width for all (px), kept when the planner it is from leaves. */
  private rowHead: number | null = null;
  /** A drag of one's row heads under way: every planner is drawn at it. */
  private rowHeadDrag: { by: PlannerLinkMember; px: number } | null = null;
  /** `false` from the end of a drag until its outcome is drawn. */
  private rowHeadDrawn = true;
  /** The width the handles last heard. */
  private rowHeadTold: number | null = null;
  private warned = new Set<string>();
  private boxTimer: ReturnType<typeof setTimeout> | null = null;
  /**
   * The group's `focusRange`: the range last scrolled to (its key), and the one waiting for its
   * weeks. One for all, so a planner that mounts again does not scroll to it a second time.
   */
  readonly focus: { seen: string | null; wanted: string | null } = { seen: null, wanted: null };

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  /** What holds for all now; `null` while no planner is mounted. */
  readonly getView = () => this.view;

  /** The linked planners in document order, the leader first. */
  planners(): readonly PlannerLinkMember[] {
    return this.members;
  }

  // --- joining and leaving -------------------------------------------------------------------

  join(port: PlannerLinkPort, input: PlannerLinkInput): PlannerLinkMember {
    const member: PlannerLinkMember = {
      port,
      input,
      controller: null,
      at: null,
      known: 0,
      laidOut: false,
      rowHead: null,
      rowHeadSet: null,
      unbind: null,
    };
    const root = port.root();
    const before = this.members.findIndex((m) => {
      const other = m.port.root();
      return (
        root !== null &&
        other !== null &&
        (root.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
      );
    });
    this.members.splice(before < 0 ? this.members.length : before, 0, member);
    if (this.members[0] === member) {
      this.adopt(input.strip);
      this.url = input.url;
    }
    this.refresh();
    return member;
  }

  leave(member: PlannerLinkMember) {
    const was = this.view;
    member.unbind?.();
    this.members = this.members.filter((m) => m !== member);
    if (this.rowHeadDrag?.by === member) this.rowHeadDrag = null;
    if (this.members.length === 0) {
      this.strip = null;
      this.extent = NO_EXTENT;
      this.url = null;
      this.shown = false;
      this.rowHead = null;
      this.rowHeadTold = null;
      this.rowHeadDrawn = true;
      this.focus.seen = null;
      this.focus.wanted = null;
      this.refresh();
      return;
    }
    // Who stays, stays as it was: what the planner that left said (its URL state, its controlled
    // preset or range) is what is shown on.
    if (was) this.url = { preset: was.preset, ...was.range };
    this.refresh();
    this.shareRowHead();
    // A moment later, when the whole page is not going too: the leader's own URL state says it.
    queueMicrotask(() => {
      const leader = this.members[0];
      const now = this.view;
      if (!leader || !now || !this.url) return;
      const own = leader.input.url;
      if (
        !now.presetControlled &&
        own.preset !== this.url.preset &&
        leader.input.presets.includes(this.url.preset)
      ) {
        leader.port.url().setPreset(this.url.preset);
      }
      const { first, days } = this.url;
      if (
        !now.rangeControlled &&
        now.preset === "day" &&
        !same([own.first, own.days], [first, days])
      ) {
        leader.port.url().setRange(first, days);
      }
    });
  }

  /** After every commit of a planner: what it has now, and the strip it drew (once it joined). */
  update(member: PlannerLinkMember, input: PlannerLinkInput, commit: PlannerLinkCommit | null) {
    const prev = member.input;
    if (!same(prev, input)) {
      member.input = input;
      if (member === this.members[0]) {
        if (!same(prev.strip, input.strip)) this.adopt(input.strip);
        if (!same(prev.url, input.url)) this.url = input.url;
      }
      // Taken away by its host (not gone with its planner): set again, it is scrolled to again.
      if (prev.focusRange && !input.focusRange) {
        this.focus.seen = null;
        this.focus.wanted = null;
      }
      this.refresh();
    }
    this.bind(member);
    if (commit) this.committed(member, commit);
  }

  /** After the paint: the strip is on screen; a development build hears what does not agree. */
  settled() {
    if (this.members.length === 0) return;
    this.shown = true;
    if (!isPlannerDevelopment()) return;
    this.checkOptions();
    this.checkRowHeads();
    this.checkBoxesSoon();
  }

  // --- what holds for all --------------------------------------------------------------------

  /** The leader's strip: opened anew, or, once somebody moved it, grown to hold what is loaded. */
  private adopt(strip: PlannerStrip) {
    const old = this.strip;
    if (old && same(old, strip)) return;
    this.strip = strip;
    const today = this.members[0]?.input.today;
    if (old && today && this.shown && this.moved()) {
      const from = plannerWindow(today, old, this.extent);
      const base = plannerWindow(today, strip);
      this.extent = {
        before: Math.max(0, Math.ceil(daysBetween(from.first, base.first) / 7)),
        after: Math.max(0, Math.ceil(daysBetween(windowLast(base), windowLast(from)) / 7)),
      };
      return;
    }
    this.extent = NO_EXTENT;
    this.openSeq++;
  }

  /** The Week is not where it opened: weeks were loaded, or somebody scrolled. */
  private moved(): boolean {
    if (this.extent.before > 0 || this.extent.after > 0) return true;
    return this.members.some((m) => {
      const el = m.controller?.element;
      if (!el || m.at?.strip !== "weeks" || !this.isLaidOut(m)) return false;
      return Math.abs(el.scrollLeft - m.at.open * (m.controller?.columnWidthPx() ?? 0)) >= 1;
    });
  }

  /** The window's extent, changed: the same for every planner, each lists its own collection. */
  setExtent(change: (extent: PlannerExtent) => PlannerExtent) {
    this.extent = change(this.extent);
    this.refresh();
  }

  /** The URL state in effect: the leader's. */
  leaderUrl(): PlannerUrl | null {
    return this.members[0]?.port.url() ?? null;
  }

  /** Every planner's host options: what is asked for in one, each host hears. */
  hosts(): (PlannerHostOptions | undefined)[] {
    return this.members.map((m) => m.port.host());
  }

  private refresh() {
    const next = this.read();
    if (same(next, this.view)) return;
    this.view = next;
    for (const l of [...this.listeners]) l();
  }

  private read(): PlannerLinkView | null {
    const leader = this.members[0];
    if (!leader || !this.strip || !this.url) return null;
    // The leader's own word first, then in document order.
    const given = <K extends "preset" | "dayRange" | "focusRange">(key: K) =>
      this.members.find((m) => m.input[key] !== null)?.input[key] ?? null;
    const preset = given("preset");
    const range = given("dayRange");
    return {
      strip: this.strip,
      extent: this.extent,
      openSeq: this.openSeq,
      today: leader.input.today,
      presets: leader.input.presets,
      preset: preset ?? this.url.preset,
      presetControlled: preset !== null,
      range: range ?? { first: this.url.first, days: this.url.days },
      rangeControlled: range !== null,
      rangeHandled: this.members.some((m) => m.input.dayRangeHandled),
      focusRange: given("focusRange"),
    };
  }

  // --- one sideways position -----------------------------------------------------------------

  private isLaidOut(m: PlannerLinkMember): boolean {
    const el = m.controller?.element;
    return !!el && el.clientWidth > 0 && (m.controller?.columnWidthPx() ?? 0) > 0;
  }

  /** The planner's own frame, or (it is in a hidden tab) one that can scroll for it. */
  scroller(member: PlannerLinkMember | null): ScrollFrameController | null {
    if (member && this.isLaidOut(member)) return member.controller;
    const strip = member?.at?.strip;
    const other = this.members.find((m) => m.at?.strip === strip && this.isLaidOut(m));
    return other?.controller ?? member?.controller ?? null;
  }

  /** The frame's controller, followed for as long as it is the planner's. */
  private bind(m: PlannerLinkMember) {
    const controller = m.port.controller();
    if (controller === m.controller && m.unbind) return;
    m.unbind?.();
    const el = controller?.element;
    if (!controller || !el) return;
    m.controller = controller;
    m.at = null;
    controller.setSync({
      scrolled: () => this.scrolled(m),
      intent: () => {
        for (const o of this.members) if (o !== m) o.controller?.stop();
      },
      resized: () => this.resized(m),
    });
    // The planner's own row heads' width, beside the shared one its row heads then have. A frame
    // later, as the controller's own measures: a write in the observer's callback would resize
    // what is observed in the same frame.
    let frame: number | null = null;
    const token = watchRowHeadToken(el, () => {
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        this.measureRowHead(m, token.width());
      });
    });
    m.unbind = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      token.stop();
      writeRowHead(controller, null);
      controller.setSync(null);
      m.controller = null;
      m.unbind = null;
    };
    this.measureRowHead(m, token.width());
    this.applyRowHead();
  }

  /** A planner drew a strip: on the group's day, wherever its own window starts. */
  private committed(m: PlannerLinkMember, commit: PlannerLinkCommit) {
    const c = m.controller;
    const el = c?.element;
    if (!c || !el) return;
    const prev = m.at;
    const first = dayNumber(commit.first);
    m.at = { strip: commit.strip, first, open: commit.open, openSeq: commit.openSeq };
    if (prev && same(prev, m.at)) return;
    m.laidOut = this.isLaidOut(m);
    if (prev?.strip === commit.strip) {
      if (prev.openSeq !== commit.openSeq) c.reset(commit.open);
      // Weeks added (or taken) at the left: the same day stays at the edge, before the paint.
      else if (prev.first !== first) {
        c.moveTo(el.scrollLeft + (prev.first - first) * c.columnWidthPx());
      } else return;
    } else {
      const other = this.members.find(
        (o) => o !== m && o.at?.strip === commit.strip && this.isLaidOut(o),
      );
      if (other) this.place(m, other);
      else if (!prev) c.reset(commit.open);
    }
    m.known = el.scrollLeft;
  }

  /** Put `m` on the day `from` is on. Not laid out: when it is (`resized`). */
  private place(m: PlannerLinkMember, from: PlannerLinkMember) {
    if (!m.at || !from.at || !m.controller || !from.controller?.element) return;
    if (!this.isLaidOut(m)) return;
    const theirs = from.controller.columnWidthPx();
    const col = m.controller.columnWidthPx();
    const left = from.controller.element.scrollLeft;
    const inPx = Math.abs(col - theirs) < 0.01 ? left : (left / theirs) * col;
    m.known = m.controller.moveTo(inPx + (from.at.first - m.at.first) * col);
  }

  private scrolled(m: PlannerLinkMember) {
    const el = m.controller?.element;
    if (!el || !m.at) return;
    const left = el.scrollLeft;
    // Up and down only, or the echo of the link's own write.
    if (Math.abs(left - m.known) < 0.01) return;
    m.known = left;
    if (!this.isLaidOut(m)) return;
    for (const o of this.members) {
      if (o !== m && o.at?.strip === m.at.strip) this.place(o, m);
    }
  }

  private resized(m: PlannerLinkMember) {
    const now = this.isLaidOut(m);
    const shown = now && !m.laidOut;
    const changed = now !== m.laidOut;
    m.laidOut = now;
    // Different widths are one only while both are shown.
    if (changed) this.shareRowHead();
    // Out of a hidden tab: to where the others went meanwhile.
    if (shown) {
      const other = this.members.find(
        (o) => o !== m && o.at?.strip === m.at?.strip && this.isLaidOut(o),
      );
      if (other) this.place(m, other);
    }
    if (isPlannerDevelopment()) this.checkBoxesSoon();
  }

  // --- the row heads' width ------------------------------------------------------------------

  /** The width all are drawn at (px), a drag's included; `null`: not known yet. */
  readonly getRowHead = () => this.rowHeadDrag?.px ?? this.rowHead;

  /** What the tokens alone give: the widest of those mounted. */
  rowHeadToken(): number | null {
    const own = this.members.flatMap((m) => m.rowHead ?? []);
    return own.length > 0 ? Math.max(...own) : null;
  }

  /** What `member` has set over its token now (after each of its commits). */
  setRowHead(member: PlannerLinkMember, next: PlannerLinkRowHead | null) {
    if (same(member.rowHeadSet, next) && this.rowHeadDrawn) return;
    member.rowHeadSet = next;
    this.rowHeadDrawn = true;
    this.shareRowHead(this.rowHeadToken());
  }

  /** `member`'s handle is dragged: all are drawn at `px`, none is told. */
  dragRowHead(member: PlannerLinkMember, px: number) {
    this.rowHeadDrag = { by: member, px };
    this.applyRowHead();
  }

  /** The drag is over; the commit after it (`setRowHead`) draws what came of it. */
  endRowHeadDrag() {
    this.rowHeadDrag = null;
    this.rowHeadDrawn = false;
  }

  /** `member` was dragged to `px` (`null`: back to the token): the others that keep their own. */
  adoptRowHead(member: PlannerLinkMember, px: number | null) {
    for (const m of this.members) if (m !== member) m.port.adoptRowHead(px);
  }

  private measureRowHead(m: PlannerLinkMember, own: number) {
    if (!(own > 0) || own === m.rowHead) return;
    const joined = m.rowHead === null;
    m.rowHead = own;
    // One that joins may only widen it: a wider planner that left keeps its width in force, or
    // the days of those that stayed would move.
    this.shareRowHead(joined ? Math.max(this.rowHead ?? 0, own) : this.rowHeadToken());
  }

  /**
   * The width for all: the first host's `rowHeadWidth` in document order, else the first dragged
   * one, among the planners that are shown; else `token` (left out: as it is).
   */
  private shareRowHead(token?: number | null) {
    const set = this.members.filter((m) => m.rowHeadSet !== null);
    const shown = set.filter((m) => m.laidOut);
    const from = shown.length > 0 ? shown : set;
    const first = from.find((m) => m.rowHeadSet?.controlled) ?? from[0];
    this.rowHead = first?.rowHeadSet?.px ?? token ?? this.rowHead;
    this.applyRowHead();
  }

  private applyRowHead() {
    const width = this.getRowHead();
    if (width === null) return;
    for (const m of this.members) {
      const own = m.rowHead !== null && Math.abs(m.rowHead - width) < 0.01;
      writeRowHead(m.controller, own ? null : width);
    }
    if (width === this.rowHeadTold) return;
    this.rowHeadTold = width;
    for (const l of [...this.listeners]) l();
  }

  // --- development warnings, each once -------------------------------------------------------

  private warn(key: string, message: string) {
    if (this.warned.has(key)) return;
    this.warned.add(key);
    console.warn(`[jsudc] <UdcPlannerLink>: ${message}`);
  }

  private checkOptions() {
    const [leader, ...followers] = this.members;
    const view = this.view;
    if (!leader || !view) return;
    const by = leader.input.collection;
    for (const m of followers) {
      const name = m.input.collection;
      const differ = STRIP_OPTIONS.filter((k) => !same(leader.input.strip[k], m.input.strip[k]));
      if (differ.length > 0) {
        this.warn(
          `strip ${name} ${differ.join()}`,
          `the planner of "${name}" follows the strip of "${by}", the first one; its own planner_options are not used: ${differ
            .map((k) => `${k} ${m.input.strip[k]} (${by}: ${leader.input.strip[k]})`)
            .join(", ")}.`,
        );
      }
      if (m.input.timeZone !== leader.input.timeZone) {
        this.warn(
          `zone ${name}`,
          `the planner of "${name}" is in ${m.input.timeZone}, that of "${by}" in ${leader.input.timeZone}: linked planners need one time zone, or an item stands under another day.`,
        );
      }
    }
    for (const m of this.members) {
      if (m.input.presets.includes(view.preset)) continue;
      this.warn(
        `preset ${m.input.collection} ${view.preset}`,
        `the view of "${m.input.collection}" has no preset "${view.preset}": its planner stays on "${m.input.presets.join('", "')}".`,
      );
    }
    for (const key of ["preset", "dayRange", "focusRange"] as const) {
      const given = this.members.filter((m) => m.input[key] !== null);
      const first = given[0];
      const other = given.find((m) => !same(m.input[key], first?.input[key]));
      if (!first || !other) continue;
      this.warn(
        `given ${key} ${first.input.collection} ${other.input.collection}`,
        `the planners of "${first.input.collection}" and "${other.input.collection}" are given different values of planner.${key}: that of "${first.input.collection}" holds for all.`,
      );
    }
  }

  private checkRowHeads() {
    const shown = this.members.filter((m) => m.laidOut);
    const first = shown.find((m) => m.input.rowHeadWidth !== null);
    if (!first) return;
    const by = first.input.collection;
    for (const m of shown) {
      const { collection: name, rowHeadWidth: width, rowHeadResize: resize } = m.input;
      if (width !== null && width !== first.input.rowHeadWidth) {
        this.warn(
          `row heads ${by} ${name}`,
          `the planners of "${by}" and "${name}" are given different values of planner.rowHeadWidth (${first.input.rowHeadWidth}, ${width}): that of "${by}" holds for all while they are shown.`,
        );
      } else if (width === null && resize) {
        this.warn(
          `row head handle ${by} ${name}`,
          `the planner of "${name}" has rowHeadResize and no rowHeadWidth, while that of "${by}" is given one, which holds for all: give both the same rowHeadWidth and onRowHeadWidthChange.`,
        );
      }
    }
  }

  private checkBoxesSoon() {
    if (this.boxTimer !== null) clearTimeout(this.boxTimer);
    this.boxTimer = setTimeout(() => {
      this.boxTimer = null;
      const [first, ...rest] = this.members.filter((m) => m.at && this.isLaidOut(m));
      const a = first?.controller?.element;
      if (!first || !a) return;
      for (const m of rest) {
        const b = m.controller?.element;
        if (!b) continue;
        const left = Math.round(b.getBoundingClientRect().left - a.getBoundingClientRect().left);
        if (Math.abs(b.clientWidth - a.clientWidth) <= 1 && Math.abs(left) <= 1) continue;
        this.warn(
          `box ${m.input.collection}`,
          `the grid of "${m.input.collection}" is ${b.clientWidth}px wide and starts ${left}px from that of "${first.input.collection}", ${a.clientWidth}px wide: linked planners need the same width and left edge, or their days do not stand under each other.`,
        );
      }
    }, BOX_CHECK_MS);
  }
}

/** The link the planner is under; `null` without a `<UdcPlannerLink>`. */
export const PlannerLinkContext = createContext<PlannerLinkStore | null>(null);

/** The store of the nearest `<UdcPlannerLink>`: its planners, for what spans several of them. */
export const usePlannerLink = (): PlannerLinkStore | null => useContext(PlannerLinkContext);

const NEVER = () => () => {};
const NONE = () => null;
/** What holds for the linked planners; `null` without a link, or before the first has joined. */
export function usePlannerLinkView(link: PlannerLinkStore | null): PlannerLinkView | null {
  return useSyncExternalStore(
    link?.subscribe ?? NEVER,
    link?.getView ?? NONE,
    link?.getView ?? NONE,
  );
}
