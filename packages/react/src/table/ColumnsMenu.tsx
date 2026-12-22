import { Columns3 } from "lucide-react";
import { TOOLBAR_CONTROL } from "../data-view/toolbarTokens.js";
import { useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";
import { useUiKit } from "../ui-kit/context.js";
import { useColumnsMenuList } from "./columnsMenuList.js";
import {
  type UdcTableColumnItem,
  type UdcTableColumns,
  useUdcTableColumns,
} from "./columnVisibility.js";

export interface UdcColumnsMenuProps {
  /**
   * The state to draw. Left out: the state of the `UdcDataView` the menu is drawn in (any of its
   * toolbar slots). A host whose toolbar stands outside the view passes what `UdcDataView`'s
   * `onTableColumns` handed it. `null` (or no state), or hiding off: nothing is drawn.
   */
  columns?: UdcTableColumns | null | undefined;
  className?: string | undefined;
}

/**
 * The "Table columns" menu (J4): a toolbar button that opens a list of the table's columns in
 * order, one checkbox each (a column that may not be hidden is ticked and disabled), then "Show
 * every column" and "Reset to default" (the first-visit set; disabled while it is the one shown). Ticking does not close it. `UdcDataView` draws it in its toolbar's
 * right-hand group while the view's `column_visibility` is on; place it yourself in a slot with
 * `chrome.columnsMenu: false`.
 *
 * While the table's order is the person's too (`column_order`), the list is the one the renderer
 * registry carries (`columnsMenuList`, Q4): a drag handle on each movable row. With none
 * registered the menu ticks only, in the person's order.
 */
export function UdcColumnsMenu(props: UdcColumnsMenuProps) {
  const fromView = useUdcTableColumns();
  const state = props.columns === undefined ? fromView : props.columns;
  const { Button, Checkbox, Popover, PopoverContent, PopoverTrigger } = useUiKit();
  const { t } = useI18n();
  const SortableList = useColumnsMenuList();
  // Ordering alone (`column_order` without hiding): nothing here to tick.
  if (!state || state.hidingEnabled === false) return null;
  const hiddenCount = state.hidden.length;
  const title = t("APP", "COLUMNS_MENU_TITLE");
  const item = (c: UdcTableColumnItem) => (
    // biome-ignore lint/a11y/noLabelWithoutControl: the kit's checkbox inside is the control
    <label
      data-testid={`columns-menu-item-${c.id}`}
      data-hidden={c.hidden || undefined}
      data-hideable={c.hideable ? undefined : "false"}
      title={c.hideable ? undefined : t("APP", "COLUMNS_NOT_HIDEABLE")}
      className={cn(
        "udc:flex udc:h-7 udc:items-center udc:gap-2 udc:rounded-md udc:px-1.5 udc:text-[13px]",
        c.hideable ? "udc:cursor-pointer udc:hover:bg-hover" : "udc:opacity-60",
      )}
    >
      <Checkbox
        checked={!c.hidden}
        disabled={!c.hideable}
        onCheckedChange={(on) => state.setHidden(c.id, on !== true)}
      />
      <span className="udc:truncate">{c.label}</span>
    </label>
  );
  return (
    <span
      data-part="columns-menu"
      data-hidden-count={hiddenCount || undefined}
      className="udc:inline-flex"
    >
      <Popover>
        <PopoverTrigger asChild>
          <Button
            size="sm"
            variant="outline"
            data-testid="columns-menu"
            aria-label={title}
            className={cn("udc:rounded-full", TOOLBAR_CONTROL, props.className)}
          >
            <Columns3 className="udc:size-3.5!" />
            {t("APP", "COLUMNS_MENU")}
            {hiddenCount ? (
              <span
                data-testid="columns-menu-count"
                className="udc:grid udc:h-4 udc:min-w-4 udc:place-items-center udc:rounded-full udc:bg-primary udc:px-1 udc:text-[10px] udc:font-semibold udc:text-primary-foreground"
              >
                {hiddenCount}
              </span>
            ) : null}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="udc:w-64 udc:p-2"
          data-testid="columns-menu-panel"
          aria-label={title}
        >
          <div className="udc:mb-2 udc:px-1.5 udc:text-[11px] udc:font-semibold udc:tracking-wide udc:text-muted-foreground udc:uppercase">
            {title}
          </div>
          {state.orderEnabled && SortableList ? (
            <SortableList state={state} renderItem={item} />
          ) : (
            <ul className="udc-scroll-thin udc:-mx-1 udc:max-h-72 udc:overflow-y-auto udc:px-1">
              {state.columns.map((c) => (
                <li key={c.id}>{item(c)}</li>
              ))}
            </ul>
          )}
          <div className="udc:mt-2 udc:border-t udc:border-border udc:pt-2">
            <Button
              size="sm"
              variant="ghost"
              data-testid="columns-menu-show-all"
              disabled={hiddenCount === 0}
              onClick={state.showAll}
              className="udc:w-full udc:justify-start"
            >
              {t("APP", "COLUMNS_SHOW_ALL")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              data-testid="columns-menu-reset"
              disabled={state.isDefault}
              onClick={state.reset}
              className="udc:w-full udc:justify-start"
            >
              {t("APP", "COLUMNS_RESET")}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </span>
  );
}
