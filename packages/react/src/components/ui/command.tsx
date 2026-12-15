import { Check, Search } from "lucide-react";
import {
  type ComponentProps,
  createContext,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useI18nOptional } from "../../i18n/i18n.js";
import { useControllable } from "../../lib/useControllable.js";
import { cn } from "../../lib/utils.js";
import { usePopoverClose } from "./popover.js";

/** What the default filter matches the search against: an item's text and its keywords. */
export interface CommandFilterItem {
  value: string;
  text: string;
  keywords: readonly string[];
}

/** Whether an item stays in the list for `search` (never called with an empty search). */
export type CommandFilter = (item: CommandFilterItem, search: string) => boolean;

/** The default filter: every word of the search is in the item's text or keywords, any case. */
export const commandFilter: CommandFilter = (item, search) => {
  const hay = [item.text, ...item.keywords].join(" ").toLocaleLowerCase();
  return search
    .toLocaleLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => hay.includes(word));
};

const OPTION = '[role="option"]';
const ENABLED_OPTION = '[role="option"]:not([aria-disabled="true"])';

interface CommandState {
  search: string;
  setSearch: (search: string) => void;
  matches: (item: CommandFilterItem) => boolean;
  activeId: string | null;
  setActiveId: (id: string | null) => void;
  isChosen: (value: string) => boolean;
  choose: (value: string) => void;
  multiple: boolean;
  checkmarks: boolean;
  listId: string;
  label: string | undefined;
  hasInput: boolean;
  setHasInput: (has: boolean) => void;
  listRef: { current: HTMLDivElement | null };
  count: number;
}

const CommandContext = createContext<CommandState | null>(null);

function useCommand(part: string): CommandState {
  const ctx = useContext(CommandContext);
  if (!ctx) throw new Error(`<${part}> must be inside <Command>`);
  return ctx;
}

interface CommandBaseProps extends Omit<ComponentProps<"div">, "defaultValue" | "onSelect"> {
  /** The list's accessible name, also the search row's ("Assignee"). */
  label?: string;
  /** The search, controlled; leave it out to let the input keep it. */
  search?: string;
  defaultSearch?: string;
  onSearchChange?: (search: string) => void;
  /** `false` leaves every item in the list: the host filters (a search on a server). */
  shouldFilter?: boolean;
  /** Replaces the default filter (words in the text or the keywords, any case). */
  filter?: CommandFilter;
  /**
   * Stay open after a choice. Without it a choice closes the kit's `Popover` around the list (or
   * calls `onClose`); default `true` with `multiple`, `false` otherwise.
   */
  keepOpen?: boolean;
  /** Called after a choice unless `keepOpen`; the kit's `Popover` around the list closes either way. */
  onClose?: () => void;
  /** ArrowDown on the last item goes to the first, ArrowUp on the first to the last. */
  loop?: boolean;
  /** A check-mark column before every item, ticked on the chosen ones (default `true`). */
  checkmarks?: boolean;
}

export interface CommandSingleProps extends CommandBaseProps {
  multiple?: false;
  /** The chosen item's `value`, controlled; `null` for none. */
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
}

export interface CommandMultipleProps extends CommandBaseProps {
  /** Several items can be ticked; a choice toggles one. */
  multiple: true;
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
}

export type CommandProps = CommandSingleProps | CommandMultipleProps;

/**
 * A search row over a filtered list: `CommandInput`, `CommandList` holding `CommandItem`s
 * (optionally in `CommandGroup`s, between `CommandSeparator`s) and `CommandEmpty`. Arrow keys,
 * Home and End move, Enter chooses; the input keeps the focus and points at the active item
 * (`aria-activedescendant`). Single or multiple choice with a check mark on the chosen items.
 * Inside the kit's `Popover` it is a combobox. Web only.
 */
export function Command(props: CommandProps) {
  const {
    label,
    search: searchProp,
    defaultSearch = "",
    onSearchChange,
    shouldFilter = true,
    filter = commandFilter,
    keepOpen,
    onClose,
    loop = false,
    checkmarks = true,
    multiple = false,
    value: valueProp,
    defaultValue,
    onValueChange,
    className,
    onKeyDown,
    children,
    ...rest
  } = props;
  const [search, setSearch] = useControllable(searchProp, defaultSearch, onSearchChange);
  const [value, setValue] = useControllable<string | string[] | null>(
    valueProp,
    defaultValue ?? (multiple ? [] : null),
    onValueChange as ((v: string | string[] | null) => void) | undefined,
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hasInput, setHasInput] = useState(false);
  const [count, setCount] = useState(0);
  const listRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();
  const closePopover = usePopoverClose();

  const chosen = Array.isArray(value) ? value : value == null ? [] : [value];
  const isChosen = (v: string) => chosen.includes(v);
  const choose = (v: string) => {
    if (multiple) {
      setValue(chosen.includes(v) ? chosen.filter((c) => c !== v) : [...chosen, v]);
    } else setValue(v);
    if (keepOpen ?? multiple) return;
    onClose?.();
    closePopover?.();
  };
  const needle = search.trim();
  const matches = (item: CommandFilterItem) =>
    !shouldFilter || needle === "" || filter(item, needle);

  const options = useCallback(
    (): HTMLElement[] => Array.from(listRef.current?.querySelectorAll(ENABLED_OPTION) ?? []),
    [],
  );

  // After every render: count what is shown (for CommandEmpty), and keep the active item one
  // that is shown, the first chosen one when there is none yet, else the first.
  useLayoutEffect(() => {
    const shown = listRef.current?.querySelectorAll(OPTION).length ?? 0;
    if (shown !== count) setCount(shown);
    const enabled = options();
    if (activeId && enabled.some((o) => o.id === activeId)) return;
    const first =
      enabled.find((o) => o.getAttribute("aria-selected") === "true") ?? enabled[0] ?? null;
    if ((first?.id ?? null) !== activeId) setActiveId(first?.id ?? null);
  });

  // A new search starts again at the first item.
  const lastSearch = useRef(search);
  useLayoutEffect(() => {
    if (lastSearch.current === search) return;
    lastSearch.current = search;
    setActiveId(options()[0]?.id ?? null);
  }, [search, options]);

  const move = (to: HTMLElement | undefined) => {
    if (!to) return;
    setActiveId(to.id);
    to.scrollIntoView?.({ block: "nearest" });
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || e.nativeEvent.isComposing) return;
    const all = options();
    const at = all.findIndex((o) => o.id === activeId);
    const step = (d: 1 | -1) => {
      if (at < 0) return all[d === 1 ? 0 : all.length - 1];
      const next = at + d;
      if (next < 0) return loop ? all[all.length - 1] : all[0];
      if (next >= all.length) return loop ? all[0] : all[all.length - 1];
      return all[next];
    };
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        move(step(1));
        break;
      case "ArrowUp":
        e.preventDefault();
        move(step(-1));
        break;
      case "Home":
        e.preventDefault();
        move(all[0]);
        break;
      case "End":
        e.preventDefault();
        move(all[all.length - 1]);
        break;
      case "Enter": {
        const item = all[at];
        if (!item) return;
        e.preventDefault();
        item.click();
        break;
      }
    }
  };

  return (
    <CommandContext.Provider
      value={{
        search,
        setSearch,
        matches,
        activeId,
        setActiveId,
        isChosen,
        choose,
        multiple,
        checkmarks,
        listId,
        label,
        hasInput,
        setHasInput,
        listRef,
        count,
      }}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the keys come from the input (or the list) inside */}
      <div
        data-slot="command"
        className={cn(
          "udc:flex udc:w-full udc:min-w-0 udc:flex-col udc:overflow-hidden udc:text-foreground",
          className,
        )}
        onKeyDown={handleKeyDown}
        {...rest}
      >
        {children}
      </div>
    </CommandContext.Provider>
  );
}

export type CommandInputProps = Omit<
  ComponentProps<"input">,
  "value" | "defaultValue" | "onChange" | "type"
>;

/** The search row: a combobox over the list, holding the focus while the keys move the list. */
export function CommandInput({ className, placeholder, ...props }: CommandInputProps) {
  const ctx = useCommand("CommandInput");
  const i18n = useI18nOptional();
  const { setHasInput } = ctx;
  useLayoutEffect(() => {
    setHasInput(true);
    return () => setHasInput(false);
  }, [setHasInput]);
  return (
    <div
      data-slot="command-input"
      className="udc:flex udc:h-9 udc:shrink-0 udc:items-center udc:gap-2 udc:border-b udc:border-border udc:px-2.5"
    >
      <Search aria-hidden className="udc:size-4 udc:shrink-0 udc:text-muted-foreground" />
      <input
        type="text"
        role="combobox"
        aria-expanded
        aria-controls={ctx.listId}
        aria-autocomplete="list"
        aria-activedescendant={ctx.activeId ?? undefined}
        aria-label={props["aria-label"] ?? ctx.label}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        placeholder={placeholder ?? i18n?.t("APP", "LOOKUP_SEARCH") ?? "Search…"}
        className={cn(
          "udc:h-full udc:w-full udc:min-w-0 udc:flex-1 udc:border-0 udc:bg-transparent udc:p-0 udc:text-[13px] udc:text-foreground udc:outline-none udc:placeholder:text-muted-foreground",
          className,
        )}
        {...props}
        value={ctx.search}
        onChange={(e) => ctx.setSearch(e.target.value)}
      />
    </div>
  );
}

/** The listbox. Scrolls past `max-h-72`. */
export function CommandList({ className, children, ...props }: ComponentProps<"div">) {
  const ctx = useCommand("CommandList");
  return (
    <div
      ref={ctx.listRef}
      id={ctx.listId}
      role="listbox"
      aria-multiselectable={ctx.multiple || undefined}
      aria-label={props["aria-label"] ?? ctx.label}
      // Without a search row the list itself takes the focus and points at the active item.
      tabIndex={ctx.hasInput ? -1 : 0}
      aria-activedescendant={ctx.hasInput ? undefined : (ctx.activeId ?? undefined)}
      data-slot="command-list"
      className={cn(
        "udc-scroll-thin udc:max-h-72 udc:overflow-y-auto udc:overflow-x-hidden udc:p-1 udc:outline-none",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

/** Drawn only while the search leaves no item; "No match" (translated) without children. */
export function CommandEmpty({ className, children, ...props }: ComponentProps<"div">) {
  const ctx = useCommand("CommandEmpty");
  const i18n = useI18nOptional();
  if (ctx.count > 0) return null;
  return (
    <div
      data-slot="command-empty"
      className={cn(
        "udc:px-2 udc:py-5 udc:text-center udc:text-[13px] udc:text-muted-foreground",
        className,
      )}
      {...props}
    >
      {children ?? i18n?.t("APP", "LOOKUP_NO_MATCH") ?? "No match"}
    </div>
  );
}

export interface CommandGroupProps extends ComponentProps<"div"> {
  /** The group's title, also its accessible name. */
  heading?: ReactNode;
}

/** Items under a heading; hidden while the search leaves none of them. */
export function CommandGroup({ heading, className, children, ...props }: CommandGroupProps) {
  // Read so the group draws again (and re-checks below) whenever the search moves.
  useCommand("CommandGroup");
  const ref = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const [empty, setEmpty] = useState(false);
  useLayoutEffect(() => {
    const none = !ref.current?.querySelector(OPTION);
    if (none !== empty) setEmpty(none);
  });
  return (
    // biome-ignore lint/a11y/useSemanticElements: a listbox's group is a div with role="group", not a fieldset
    <div
      ref={ref}
      role="group"
      aria-labelledby={heading ? headingId : undefined}
      hidden={empty || undefined}
      data-slot="command-group"
      className={cn("udc:py-1 udc:first:pt-0", className)}
      {...props}
    >
      {heading ? (
        <div
          id={headingId}
          aria-hidden
          className="udc:px-2 udc:pt-1 udc:pb-1 udc:text-[11px] udc:font-medium udc:text-muted-foreground"
        >
          {heading}
        </div>
      ) : null}
      {children}
    </div>
  );
}

/** A line between groups; hidden while there is a search, as the groups move. */
export function CommandSeparator({ className, ...props }: ComponentProps<"hr">) {
  const ctx = useCommand("CommandSeparator");
  if (ctx.search.trim() !== "") return null;
  return (
    <hr
      data-slot="command-separator"
      className={cn("udc:-mx-1 udc:my-1 udc:h-px udc:border-0 udc:bg-border", className)}
      {...props}
    />
  );
}

export interface CommandItemProps extends Omit<ComponentProps<"div">, "onSelect"> {
  /** The item's key: what `value` / `onValueChange` carry. Unique in the list. */
  value: string;
  /** The text the search matches; default the children when they are a string, else `value`. */
  textValue?: string;
  /** More words the search matches ("fr" for France). */
  keywords?: readonly string[];
  disabled?: boolean;
  /** Runs on a click or Enter, before the choice is recorded. */
  onSelect?: (value: string) => void;
}

/** One option: hidden when the search does not match it, ticked when chosen. */
export function CommandItem({
  value,
  textValue,
  keywords = [],
  disabled = false,
  onSelect,
  className,
  children,
  ...props
}: CommandItemProps) {
  const ctx = useCommand("CommandItem");
  const id = useId();
  const text = textValue ?? (typeof children === "string" ? children : value);
  if (!ctx.matches({ value, text, keywords })) return null;
  const chosen = ctx.isChosen(value);
  const active = ctx.activeId === id;
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the keys are the input's (aria-activedescendant)
    <div
      id={id}
      role="option"
      tabIndex={-1}
      aria-selected={chosen}
      aria-disabled={disabled || undefined}
      data-value={value}
      data-active={active || undefined}
      data-chosen={chosen || undefined}
      data-slot="command-item"
      className={cn(
        "udc:flex udc:h-8 udc:cursor-default udc:select-none udc:items-center udc:gap-2 udc:rounded-md udc:px-2 udc:text-[13px] udc:outline-none",
        "udc:[&_svg]:size-4 udc:[&_svg]:shrink-0",
        active && "udc:bg-hover",
        disabled && "udc:pointer-events-none udc:opacity-50",
        className,
      )}
      // The focus stays in the search row.
      onMouseDown={(e) => e.preventDefault()}
      onMouseMove={() => !disabled && !active && ctx.setActiveId(id)}
      onClick={() => {
        if (disabled) return;
        ctx.setActiveId(id);
        onSelect?.(value);
        ctx.choose(value);
      }}
      {...props}
    >
      {ctx.checkmarks ? (
        <Check
          aria-hidden
          data-slot="command-check"
          className={cn("udc:text-primary", !chosen && "udc:invisible")}
        />
      ) : null}
      {children ?? value}
    </div>
  );
}
