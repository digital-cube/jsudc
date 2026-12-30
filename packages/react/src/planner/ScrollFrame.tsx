// The scroll frame (J8a): a head and panels of rows over columns of equal width, all on ONE
// sideways scroll. It knows nothing of a collection, a renderer or dates: a planner (J8b) puts
// its days in the columns, its people in the rows and its teams in the panels.
//
// How it holds the contract: the head and every panel are inside one scroll container, so they
// cannot be at two sideways positions (there is only one). The head is sticky at the top, the
// row heads and the panel heads at the left, a span's label just right of the row heads. The
// "floating panels" look (rounded, bordered panels with a transparent gap between them) is drawn
// by two layers per panel that stay in the viewport sideways (sticky, as wide as the visible
// part, which the controller measures on resize, never on scroll): a ground under the rows and a border over them. A panel's top corners belong to its
// head and its bottom corners to a strip as tall as the radius, so no cell scrolls under a
// rounded corner.
//
// The one part with a sideways position of its own is the row heads' content, when asked for
// (`rowHeadScroll`, R9): their cells stay in the frame's scroll, and what is in them is moved
// under them by one position (`rowHeadScroll.ts`), never by a second scroll container.
//
// The layout that the contract rests on (overflow, sticky, z-order, widths) is in inline styles,
// so it holds without the stylesheet; colours, borders and radii are classes and tokens
// (`.udc-scroll-frame*` in tokens.css).
import {
  type CSSProperties,
  createContext,
  type HTMLAttributes,
  type ReactNode,
  type Ref,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "../lib/utils.js";
import { ROW_HEAD, SET_ROW_HEAD } from "./frameNames.js";
import { RowHeadScrollbar } from "./RowHeadScrollbar.js";
import { RowHeadScroll } from "./rowHeadScroll.js";
import type {
  EdgeAutoScroll,
  EdgeAutoScrollOptions,
  ScrollFrameController,
  ScrollFrameLength,
  ScrollFramePosition,
} from "./scrollController.js";
import { resolveLength, VISIBLE_WIDTH_VAR } from "./scrollController.js";
import { useScrollFrame } from "./useScrollFrame.js";

/** The frame's CSS variables, each with its default. A host sets them in CSS or by the props. */
const COL = "var(--udc-frame-col-width, 3.5rem)";
const GAP = "var(--udc-frame-gap, 0.5rem)";
const RADIUS = "var(--udc-frame-radius, calc(var(--radius, 0.5rem) * 1.5))";
const LINE = "var(--udc-frame-row-height, 2.5rem)";
/** What stays in view sideways: the visible width, the controller's measure, else the whole. */
const VISIBLE = `min(100%, var(${VISIBLE_WIDTH_VAR}, 100%))`;

const css = (v: ScrollFrameLength | undefined) => (typeof v === "number" ? `${v}px` : v);

/** Z-order inside the frame: cells < row heads < a panel's border < the head. */
const Z = { rowHead: 2, border: 4, head: 10 } as const;

interface FrameContext {
  columns: number;
  /** The row heads' width, a CSS length. */
  rowHead: string;
  /** The row heads' own sideways scroll (`rowHeadScroll`), `null` without it. */
  scroll: RowHeadScroll | null;
}
const Ctx = createContext<FrameContext | null>(null);
function useFrame(part: string): FrameContext {
  const c = useContext(Ctx);
  if (!c) throw new Error(`<${part}> must be inside a <ScrollFrame>.`);
  return c;
}

/** The body's columns: `columns` tracks of the column width. */
const tracks = (columns: number) => `repeat(${Math.max(columns, 0)}, ${COL})`;

/**
 * What is in a head's cell (the corner, a row head): as wide as the cell leaves it, laid out as
 * the cell lays out its own. With `scroll` it is moved under the cell, with all the others.
 */
function HeadContent({
  scroll,
  className,
  style,
  children,
}: {
  scroll: RowHeadScroll | null;
  className?: string | undefined;
  style?: CSSProperties | undefined;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const content = ref.current;
    const cell = content?.parentElement;
    return scroll && content && cell ? scroll.attach(cell, content) : undefined;
  }, [scroll]);
  return (
    <div
      ref={ref}
      data-testid={scroll ? "scroll-frame-scrolled" : undefined}
      className={className}
      style={{
        display: "flex",
        flex: "1 1 0%",
        alignItems: "inherit",
        alignSelf: "stretch",
        minWidth: 0,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/**
 * A panel's ground and border: a layer as tall as the panel and as wide as the visible part of
 * it, kept at the viewport's left while the content scrolls (sticky). `under`: the ground,
 * painted first; otherwise the border, painted over the rows (it takes no pointer).
 */
function PanelLayer({ under, className }: { under: boolean; className: string }) {
  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        ...(under ? {} : { zIndex: Z.border }),
      }}
    >
      <div
        className={className}
        style={{
          position: "sticky",
          left: 0,
          height: "100%",
          // The visible part of the panel: the container's visible width (the controller
          // measures it), or the panel's own when it is narrower.
          width: VISIBLE,
          borderRadius: RADIUS,
        }}
      />
    </div>
  );
}

export interface ScrollFrameHandle {
  /** The scroll container. */
  readonly element: HTMLElement | null;
  /** The controller (`position`, `subscribe`, `columnWidthPx`). */
  readonly controller: ScrollFrameController;
  /** Put `column` at the content's left edge, right after the row heads. */
  scrollToColumn(column: number, options?: { behavior?: ScrollBehavior }): void;
  /** Where the strip is now. */
  position(): ScrollFramePosition;
  /**
   * An edge auto-scroll for a drag over the frame: its left zone starts after the row heads.
   * `null` before the frame is mounted.
   */
  edgeAutoScroll(options?: EdgeAutoScrollOptions): EdgeAutoScroll | null;
}

export interface ScrollFrameProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "role" | "onScroll"> {
  /** How many columns (days, hours…), all of one width. */
  columns: number;
  /** A column's width: px, or a CSS length. Default `--udc-frame-col-width`, else 3.5rem. */
  columnWidth?: ScrollFrameLength | undefined;
  /** The row heads' width (the sticky column at the left). Default `--udc-frame-row-head-width`, else 12rem. */
  rowHeadWidth?: ScrollFrameLength | undefined;
  /** The space between the head and the panels, and between panels. Default `--udc-frame-gap`, else 0.5rem. */
  gap?: ScrollFrameLength | undefined;
  /** The panels' corner radius. Default `--udc-frame-radius`, else 1.5 × `--radius`. */
  radius?: ScrollFrameLength | undefined;
  /** The frame's height (it scrolls down inside it, under its sticky head). Default `100%`. */
  height?: ScrollFrameLength | undefined;
  /** Where the strip opens: this column at the left edge, once per mount (also when the content comes later). */
  initialColumn?: number | undefined;
  /** A change moves the strip back to `initialColumn`; nothing else moves it. */
  resetKey?: unknown;
  /** The head: `ScrollFrameHeadLine`s of `ScrollFrameHeadCell`s, sticky at the top. */
  head?: ReactNode;
  /** The head's top-left cell, over the row heads (sticky both ways). */
  corner?: ReactNode;
  /**
   * Drawn in the corner over `corner`, in the same place, and never scrolled by `rowHeadScroll`:
   * a button of the frame's own while `corner` holds the names of the row heads' columns.
   */
  cornerFixed?: ReactNode;
  /**
   * The row heads scroll sideways on their own: content wider than their width (columns of fixed
   * widths; set a `min-width`) moves under it, in the corner and in every row head together, by a
   * wheel or a drag over them, a scrollbar under them, or its arrow keys; the columns stay where
   * they are, and their scroll does not move it. Panel heads are not part of it. The scrollbar is
   * drawn beside the frame, over it: the frame's parent must be positioned (`position: relative`).
   * Default `false`.
   */
  rowHeadScroll?: boolean | undefined;
  /** The panels (`ScrollFramePanel`). */
  children?: ReactNode;
  /** Mouse panning on an empty part of the grid. Default `true`. */
  pan?: boolean | undefined;
  /**
   * One of several frames kept on the same days (`<UdcPlannerLink>` sets it): a vertical scrollbar
   * that takes room is always there, so one that only one frame needs does not make its columns
   * differ from the others'. (Not `scrollbar-gutter`: the columns beyond the visible ones would
   * show in the empty gutter.)
   */
  linked?: boolean | undefined;
  /**
   * The row heads take the width written on the frame as `--udc-frame-row-head-set`, over
   * `rowHeadWidth` and the token, while there is one: what the planner sets for its own
   * `rowHeadWidth`, a drag of its handle and linked planners' shared width. Default `false`.
   */
  rowHeadSet?: boolean | undefined;
  /** Told when the position changes, at most once a frame. */
  onPositionChange?: ((position: ScrollFramePosition) => void) | undefined;
  /** The scroll controller's handle. */
  ref?: Ref<ScrollFrameHandle> | undefined;
}

/**
 * The scroll frame: one scroll container (`role="grid"`) holding the head and the panels.
 * Needs a bounded height to scroll down (a parent with a height, or the `height` prop).
 */
export function ScrollFrame({
  columns,
  columnWidth,
  rowHeadWidth,
  gap,
  radius,
  height = "100%",
  initialColumn,
  resetKey,
  head,
  corner,
  cornerFixed,
  rowHeadScroll = false,
  children,
  pan,
  linked = false,
  rowHeadSet = false,
  onPositionChange,
  ref,
  className,
  style,
  ...rest
}: ScrollFrameProps) {
  const api = useScrollFrame({
    columns,
    // Measured where it is used, so a CSS variable set by the host counts.
    columnWidth: columnWidth ?? COL,
    initialColumn,
    resetKey,
    pan,
  });
  const { controller } = api;
  const rowHead = rowHeadSet ? SET_ROW_HEAD : ROW_HEAD;

  useImperativeHandle(
    ref,
    () => ({
      get element() {
        return controller.element;
      },
      controller,
      scrollToColumn: api.scrollToColumn,
      position: api.position,
      edgeAutoScroll: (options) =>
        api.edgeAutoScroll({
          insetLeft: () =>
            resolveLength(controller.element, rowHeadSet ? rowHead : (rowHeadWidth ?? rowHead)),
          ...options,
        }),
    }),
    [api, controller, rowHeadWidth, rowHeadSet, rowHead],
  );

  useEffect(
    () => (onPositionChange ? controller.subscribe(onPositionChange) : undefined),
    [controller, onPositionChange],
  );

  const [heads] = useState(() => new RowHeadScroll(() => controller.element));
  const scroll = rowHeadScroll ? heads : null;
  useLayoutEffect(() => {
    controller.setSide(scroll);
    return () => controller.setSide(null);
  }, [controller, scroll]);

  const ctx = useMemo(() => ({ columns, rowHead, scroll }), [columns, rowHead, scroll]);
  const vars = {
    ...(columnWidth !== undefined ? { "--udc-frame-col-width": css(columnWidth) } : {}),
    ...(rowHeadWidth !== undefined ? { "--udc-frame-row-head-width": css(rowHeadWidth) } : {}),
    ...(gap !== undefined ? { "--udc-frame-gap": css(gap) } : {}),
    ...(radius !== undefined ? { "--udc-frame-radius": css(radius) } : {}),
  } as CSSProperties;

  return (
    <Ctx.Provider value={ctx}>
      {/* biome-ignore lint/a11y/useSemanticElements: an ARIA grid over a scroll container, not a table */}
      <div
        // The grid itself takes the focus: the keys scroll it (J8c moves a cell focus in it).
        tabIndex={0}
        data-testid="scroll-frame"
        {...rest}
        ref={api.ref}
        role="grid"
        aria-colcount={columns + 1}
        data-columns={columns}
        className={cn("udc-scroll-frame", className)}
        style={{
          ...vars,
          // THE scroll container: the head and every panel scroll with it, both ways.
          overflowX: "auto",
          overflowY: linked ? "scroll" : "auto",
          position: "relative",
          height: css(height),
          maxWidth: "100%",
          minWidth: 0,
          // A sideways swipe at an end does not go back a page; nothing scrolls the page sideways.
          overscrollBehaviorX: "contain",
          ...style,
        }}
      >
        <div
          data-scroll-frame-content=""
          style={{
            position: "relative",
            // Known from the props, not from the rows: an empty frame is already as wide as a
            // full one, so where it opens does not wait for the data.
            width: `calc(${rowHead} + ${Math.max(columns, 0)} * ${COL})`,
            minWidth: "100%",
          }}
        >
          {head !== undefined || corner !== undefined || cornerFixed !== undefined ? (
            <ScrollFrameHead corner={corner} fixed={cornerFixed}>
              {head}
            </ScrollFrameHead>
          ) : null}
          {children}
        </div>
      </div>
      {scroll ? <RowHeadScrollbar scroll={scroll} frame={() => controller.element} /> : null}
    </Ctx.Provider>
  );
}

/** The head: sticky at the top, a floating panel of its own; the corner stays at the left. */
function ScrollFrameHead({
  corner,
  fixed,
  children,
}: {
  corner: ReactNode;
  fixed: ReactNode;
  children: ReactNode;
}) {
  const { columns, rowHead, scroll } = useFrame("ScrollFrameHead");
  /** The corner's content and what stays over it, in one place: the taller gives the height. */
  const layered = scroll !== null || fixed !== undefined;
  const layer: CSSProperties = { gridArea: "1 / 1" };
  return (
    // biome-ignore lint/a11y/useSemanticElements: an ARIA grid's row group, not a table's
    <div
      role="rowgroup"
      data-testid="scroll-frame-head"
      className="udc-scroll-frame-head-wrap"
      style={{
        position: "sticky",
        top: 0,
        zIndex: Z.head,
        // The gap under the head belongs to it: with `--udc-frame-backdrop` set it hides what
        // scrolls up under the head (transparent by default).
        paddingBottom: GAP,
      }}
    >
      <div className="udc-scroll-frame-head" style={{ position: "relative", display: "flex" }}>
        <PanelLayer under className="udc-scroll-frame-ground udc-scroll-frame-head-ground" />
        {/* biome-ignore lint/a11y/useFocusableInteractive: a grid row; J8c moves the focus */}
        {/* biome-ignore lint/a11y/useSemanticElements: an ARIA grid's row, not a table's */}
        <div
          role="row"
          aria-rowindex={1}
          style={{
            position: "sticky",
            left: 0,
            zIndex: Z.rowHead,
            flex: "none",
            width: rowHead,
            display: "flex",
          }}
        >
          {/* biome-ignore lint/a11y/useFocusableInteractive: J8c moves the focus */}
          {/* biome-ignore lint/a11y/useSemanticElements: an ARIA grid's header, not a table's */}
          <div
            role="columnheader"
            aria-colindex={1}
            data-testid="scroll-frame-corner"
            className="udc-scroll-frame-corner"
            style={{
              flex: "1 1 auto",
              minWidth: 0,
              ...(layered
                ? {
                    display: "grid",
                    gridTemplateColumns: "minmax(0, 1fr)",
                    // It clips what scrolls under it.
                    ...(scroll ? { overflow: "hidden" } : {}),
                  }
                : {}),
            }}
          >
            {layered ? (
              <>
                {corner !== undefined ? (
                  <HeadContent scroll={scroll} style={layer}>
                    {corner}
                  </HeadContent>
                ) : null}
                {fixed !== undefined ? (
                  <HeadContent
                    scroll={null}
                    className="udc-scroll-frame-corner-fixed"
                    style={{ ...layer, position: "relative", zIndex: 1, pointerEvents: "none" }}
                  >
                    {fixed}
                  </HeadContent>
                ) : null}
              </>
            ) : (
              corner
            )}
          </div>
        </div>
        <div
          style={{
            flex: "none",
            width: `calc(${columns} * ${COL})`,
            position: "relative",
          }}
        >
          {children}
        </div>
        <PanelLayer under={false} className="udc-scroll-frame-border" />
      </div>
    </div>
  );
}

export interface ScrollFrameHeadLineProps extends HTMLAttributes<HTMLDivElement> {
  children?: ReactNode;
}

/** One line of the head (months, weeks, days…): its cells are placed by column and span. */
export function ScrollFrameHeadLine({
  children,
  className,
  style,
  ...rest
}: ScrollFrameHeadLineProps) {
  const { columns } = useFrame("ScrollFrameHeadLine");
  return (
    // biome-ignore lint/a11y/useFocusableInteractive: a grid row; J8c moves the focus
    // biome-ignore lint/a11y/useSemanticElements: an ARIA grid's row, not a table's
    <div
      role="row"
      data-testid="scroll-frame-head-line"
      {...rest}
      className={cn("udc-scroll-frame-head-line", className)}
      style={{ display: "grid", gridTemplateColumns: tracks(columns), ...style }}
    >
      {children}
    </div>
  );
}

export interface ScrollFrameHeadCellProps extends HTMLAttributes<HTMLDivElement> {
  /** The first column it covers (0-based). */
  column: number;
  /** How many columns it covers. Default 1. */
  span?: number | undefined;
  /**
   * The label stays in view while the span's columns pass (sticky just right of the row
   * heads). Default: on when it spans more than one column.
   */
  stickyLabel?: boolean | undefined;
  children?: ReactNode;
}

/** A head cell over `span` columns from `column`; a wide one keeps its label in view. */
export function ScrollFrameHeadCell({
  column,
  span = 1,
  stickyLabel = span > 1,
  children,
  className,
  style,
  ...rest
}: ScrollFrameHeadCellProps) {
  const { rowHead } = useFrame("ScrollFrameHeadCell");
  return (
    // biome-ignore lint/a11y/useFocusableInteractive: J8c moves the focus
    // biome-ignore lint/a11y/useSemanticElements: an ARIA grid's header, not a table's
    <div
      role="columnheader"
      aria-colindex={column + 2}
      aria-colspan={span > 1 ? span : undefined}
      data-testid="scroll-frame-head-cell"
      data-column={column}
      data-span={span}
      {...rest}
      className={cn("udc-scroll-frame-head-cell", className)}
      style={{ gridColumn: `${column + 1} / span ${span}`, minWidth: 0, ...style }}
    >
      {stickyLabel ? (
        <span
          data-testid="scroll-frame-sticky-label"
          className="udc-scroll-frame-sticky-label"
          style={{ position: "sticky", left: rowHead, display: "inline-block", maxWidth: "100%" }}
        >
          {children}
        </span>
      ) : (
        children
      )}
    </div>
  );
}

export interface ScrollFramePanelProps extends Omit<HTMLAttributes<HTMLDivElement>, "role"> {
  /** The panel's head (a team, a group), sticky at the left; its top corners are the panel's. */
  head?: ReactNode;
  /** Folded: the head alone. The strip does not move. */
  folded?: boolean | undefined;
  /** The rows (`ScrollFrameRow`). */
  children?: ReactNode;
}

/** A floating panel of rows: rounded, bordered, a gap from the next; its rows scroll with all. */
export function ScrollFramePanel({
  head,
  folded = false,
  children,
  className,
  style,
  ...rest
}: ScrollFramePanelProps) {
  const { columns } = useFrame("ScrollFramePanel");
  return (
    // biome-ignore lint/a11y/useSemanticElements: an ARIA grid's row group, not a table's
    <div
      role="rowgroup"
      data-testid="scroll-frame-panel"
      data-folded={folded || undefined}
      {...rest}
      className={cn("udc-scroll-frame-panel", className)}
      style={{
        position: "relative",
        marginBottom: GAP,
        // No head: a strip of the radius at the top, so no row reaches a rounded corner.
        paddingTop: head === undefined ? RADIUS : 0,
        // The bottom corners' strip (and the panel's padding under its last row).
        paddingBottom: folded ? 0 : RADIUS,
        ...style,
      }}
    >
      <PanelLayer under className="udc-scroll-frame-ground" />
      {head !== undefined ? (
        // biome-ignore lint/a11y/useFocusableInteractive: a grid row; J8c moves the focus
        // biome-ignore lint/a11y/useSemanticElements: an ARIA grid's row, not a table's
        <div
          role="row"
          data-testid="scroll-frame-panel-head"
          className="udc-scroll-frame-panel-head"
          style={{ position: "relative", minHeight: RADIUS }}
        >
          {/* biome-ignore lint/a11y/useFocusableInteractive: J8c moves the focus */}
          {/* biome-ignore lint/a11y/useSemanticElements: an ARIA grid's header, not a table's */}
          <div
            role="rowheader"
            aria-colindex={1}
            aria-colspan={columns + 1}
            className="udc-scroll-frame-panel-label"
            style={{ position: "sticky", left: 0, width: VISIBLE, minWidth: 0 }}
          >
            {head}
          </div>
        </div>
      ) : null}
      {folded ? null : children}
      <PanelLayer under={false} className="udc-scroll-frame-border" />
    </div>
  );
}

export interface ScrollFrameRowProps extends Omit<HTMLAttributes<HTMLDivElement>, "role"> {
  /** The row's head (a person), sticky at the left. */
  head?: ReactNode;
  /** The row's content: `ScrollFrameCell`s, placed by column, span and line. */
  children?: ReactNode;
  /** Props for the body (the columns' grid): a click handler, a test id. */
  bodyProps?: HTMLAttributes<HTMLDivElement> | undefined;
  /** Props for the head cell (`role="rowheader"`): a `tabIndex` for a roving focus, a label. */
  headProps?: (HTMLAttributes<HTMLDivElement> & Record<`data-${string}`, unknown>) | undefined;
}

/** A row: its head at the left, its body over the columns (as many lines as its cells use). */
export function ScrollFrameRow({
  head,
  children,
  bodyProps,
  headProps,
  className,
  style,
  ...rest
}: ScrollFrameRowProps) {
  const { columns, rowHead, scroll } = useFrame("ScrollFrameRow");
  return (
    // biome-ignore lint/a11y/useFocusableInteractive: a grid row; J8c moves the focus
    // biome-ignore lint/a11y/useSemanticElements: an ARIA grid's row, not a table's
    <div
      role="row"
      data-testid="scroll-frame-row"
      {...rest}
      className={cn("udc-scroll-frame-row", className)}
      style={{ position: "relative", display: "flex", ...style }}
    >
      {/* biome-ignore lint/a11y/useFocusableInteractive: J8c moves the focus */}
      {/* biome-ignore lint/a11y/useSemanticElements: an ARIA grid's header, not a table's */}
      <div
        {...headProps}
        role="rowheader"
        aria-colindex={1}
        data-testid="scroll-frame-row-head"
        className={cn("udc-scroll-frame-row-head", headProps?.className)}
        style={{
          position: "sticky",
          left: 0,
          zIndex: Z.rowHead,
          flex: "none",
          width: rowHead,
          minWidth: 0,
          ...(scroll ? { overflow: "hidden" } : {}),
          ...headProps?.style,
        }}
      >
        {scroll ? <HeadContent scroll={scroll}>{head}</HeadContent> : head}
      </div>
      <div
        data-testid="scroll-frame-row-body"
        {...bodyProps}
        className={cn("udc-scroll-frame-row-body", bodyProps?.className)}
        style={{
          position: "relative",
          flex: "none",
          width: `calc(${columns} * ${COL})`,
          display: "grid",
          gridTemplateColumns: tracks(columns),
          gridAutoRows: `minmax(${LINE}, auto)`,
          ...bodyProps?.style,
        }}
      >
        {children}
      </div>
    </div>
  );
}

export interface ScrollFrameCellProps extends Omit<HTMLAttributes<HTMLDivElement>, "role"> {
  /** The first column (0-based). */
  column: number;
  /** How many columns. Default 1. */
  span?: number | undefined;
  /** Which line of the row (0-based): a row grows a line for each one its cells use. Default 0. */
  line?: number | undefined;
  children?: ReactNode;
}

/** Content of a row over `span` columns from `column`, on `line`. */
export function ScrollFrameCell({
  column,
  span = 1,
  line = 0,
  children,
  className,
  style,
  ...rest
}: ScrollFrameCellProps) {
  useFrame("ScrollFrameCell");
  return (
    // biome-ignore lint/a11y/useFocusableInteractive: J8c moves the focus
    // biome-ignore lint/a11y/useSemanticElements: an ARIA grid's cell, not a table's
    <div
      role="gridcell"
      aria-colindex={column + 2}
      aria-colspan={span > 1 ? span : undefined}
      data-testid="scroll-frame-cell"
      data-column={column}
      data-span={span}
      data-line={line}
      {...rest}
      className={cn("udc-scroll-frame-cell", className)}
      style={{
        gridColumn: `${column + 1} / span ${span}`,
        gridRow: `${line + 1}`,
        minWidth: 0,
        ...style,
      }}
    >
      {children}
    </div>
  );
}
