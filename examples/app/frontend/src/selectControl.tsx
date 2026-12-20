import { UdcDataView } from "@jsudc/react";
import type { CSSProperties } from "react";
import { useParams, useSearchParams } from "react-router";

/**
 * `/select-control/:collection` (P5, TCKRDTQYYF): a collection's table with its selection on,
 * for the select column's options. The query string picks them:
 *
 *   ?control=kit     `selectControl="kit"`: the UI kit's Checkbox (left out: the browser's)
 *   ?width=<length>  `--udc-table-select-width` on the view's parent (left out: unset, 40 px)
 *   ?radius=<length> `--udc-checkbox-radius` there too (left out: unset)
 *
 * `mail_messages` pins two columns at the start (the unread dot and the sender), so their
 * offsets after the checkbox column show.
 */
export function SelectControlRoute() {
  const { collection = "mail_messages" } = useParams();
  const [search] = useSearchParams();
  const kit = search.get("control") === "kit";
  const width = search.get("width");
  const radius = search.get("radius");
  const style = {
    ...(width ? { "--udc-table-select-width": width } : {}),
    ...(radius ? { "--udc-checkbox-radius": radius } : {}),
  } as CSSProperties;
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="select-control-page" style={style}>
      <UdcDataView
        key={collection}
        collection={collection}
        urlState="memory"
        chrome={{ header: false }}
        selectable
        {...(kit ? { selectControl: "kit" as const } : {})}
      />
    </div>
  );
}
