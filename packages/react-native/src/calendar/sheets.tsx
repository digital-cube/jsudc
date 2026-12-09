// The calendar's sheets (spec 2026-11-30 §5.4): the event's detail (`detail.fields` drawn by the
// record sheet's `RecordFields`, the editable ones editable and saved through `useRecordEditor`;
// "Move…"; Delete with a confirmation when `detail.delete`), "Move…" itself (the no-drag path:
// the date and the start and end times with the platform's pickers, and steps of `snap_minutes`;
// the write is `movePatch`'s), the new event's title (the active enum chip prefills it, as on the
// web), and the time zone picker the zone label opens. An all-day event with dates
// (`all_day_field`) moves in its own sheet (`MoveDaysSheet`): its first and last day, written as
// `allDayPatch`'s two dates.
import type { CalendarOptions, DescribeResponse, SchemaDoc } from "@jsudc/core";
import {
  addDays,
  allZones,
  BROWSER_TZ,
  type CalendarEvent,
  type CivilDay,
  COMMON_ZONES,
  dayOf,
  daysBetween,
  daysText,
  dragDays,
  type EventDays,
  type EventOffsets,
  eventOffsets,
  eventWhenText,
  formatDay,
  formatTime,
  instantAt,
  minuteOfDay,
  offsetLabel,
  offsetMinutes,
  sameDays,
  useTimezone,
  useUdcClock,
  zonedParts,
} from "@jsudc/react/headless";
import { tableSection, useI18n } from "@jsudc/react/i18n";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  MinusIcon,
  MoveIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react-native";
import { type ReactNode, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useKitT } from "../i18n/useKitT.js";
import { useNativeUiKit } from "../kit/context.js";
import type { PickerOption } from "../kit/types.js";
import type { RecordField } from "../record/model.js";
import { RecordFields } from "../record/RecordFields.js";
import { type RecordEditorOptions, useRecordEditor } from "../record/RecordSheet.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import {
  draftEndAt,
  draftOnDay,
  draftShift,
  draftStartAt,
  draftStretch,
  type MoveDraft,
} from "./model.js";

/**
 * `Tue, Oct 27, 8:00 – 8:30 AM`, or both ends dated when it crosses midnight;
 * each end with the zone's offset as its column's `datetime_offset` says
 * (headless' `eventWhenText`).
 */
export function whenText(
  ev: Pick<CalendarEvent, "start" | "end"> & Partial<Pick<CalendarEvent, "days">>,
  intlLocale: string,
  timeZone: string,
  offsets?: EventOffsets,
): string {
  return eventWhenText(ev, intlLocale, timeZone, offsets);
}

/** The fields the detail lists: `detail.fields` (else the title), those the schema has. */
export function detailFields(
  opts: CalendarOptions,
  describe: Pick<DescribeResponse, "schema" | "view" | "capabilities">,
  readOnly: boolean,
): RecordField[] {
  const wanted = opts.detail?.fields.length ? opts.detail.fields : [{ field: opts.title_field }];
  return wanted
    .filter((f) => {
      const def = describe.schema.fields[f.field];
      return def !== undefined && def.deleted !== true;
    })
    .map((f) => ({
      field: f.field,
      config: describe.view.columns.find((c) => c.field === f.field) ?? { field: f.field },
      def: describe.schema.fields[f.field],
      editable: f.editable === true && !readOnly,
    }));
}

/** The colour band at the top of the detail: the event's colour, its time. */
function WhenBand({
  ev,
  timeZone,
  offsets,
}: {
  ev: CalendarEvent;
  timeZone: string;
  offsets: EventOffsets;
}) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const { intlLocale } = useI18n();
  const color = ev.color ?? c.primary;
  return (
    <View
      style={[
        styles.band,
        { borderLeftColor: color, borderRadius: theme.radius, backgroundColor: c.surface },
      ]}
    >
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity: 0.14 }]}
      />
      <Text
        testID="cal-detail-when"
        style={[styles.when, { color: c.foreground, fontFamily: fontFamilyOf(theme, "sans") }]}
      >
        {whenText(ev, intlLocale, timeZone, offsets)}
      </Text>
    </View>
  );
}

export interface EventDetailSheetProps {
  ev: CalendarEvent;
  collection: string;
  describe: DescribeResponse;
  opts: CalendarOptions;
  timeZone: string;
  readOnly: boolean;
  onClose: () => void;
  /** "Move…": the renderer swaps this sheet for the move sheet. */
  onMove: () => void;
  onDelete: () => Promise<void>;
  /** Asked before Save sends the edited fields (the host's `beforeChange`, kind `edit`). */
  beforeSave?: RecordEditorOptions["beforeSave"];
}

/**
 * A tapped event: its time, `detail.fields` (the editable ones with their editors and Save),
 * "Move…", and Delete with a confirmation when `detail.delete`.
 */
export function EventDetailSheet({
  ev,
  collection,
  describe,
  opts,
  timeZone,
  readOnly,
  onClose,
  onMove,
  onDelete,
  beforeSave,
}: EventDetailSheetProps) {
  const { Sheet, Button, Dialog } = useNativeUiKit();
  const { t } = useI18n();
  const kt = useKitT();
  const fields = useMemo(() => detailFields(opts, describe, readOnly), [opts, describe, readOnly]);
  const editor = useRecordEditor(collection, describe, ev.row, { beforeSave });
  const editable = fields.some((f) => f.editable);
  const [confirming, setConfirming] = useState(false);
  const canDelete = opts.detail?.delete === true && !readOnly;
  return (
    <Sheet
      testID="cal-detail"
      open
      onClose={onClose}
      title={ev.title}
      maxHeight={0.9}
      footer={
        <>
          {canDelete ? (
            <Button
              testID="cal-delete"
              variant="ghost"
              icon={Trash2Icon}
              label={t("APP", "CAL_DELETE")}
              onPress={() => setConfirming(true)}
            />
          ) : null}
          {!readOnly ? (
            <Button testID="cal-move" icon={MoveIcon} label={kt("CAL_MOVE")} onPress={onMove} />
          ) : null}
          {editable ? (
            <Button
              testID="cal-detail-save"
              variant="primary"
              label={t("APP", "SAVE")}
              loading={editor.saving}
              disabled={!editor.dirty}
              onPress={() => void editor.save()}
            />
          ) : (
            <Button
              testID="cal-detail-close"
              variant="primary"
              label={kt("CLOSE")}
              onPress={onClose}
            />
          )}
        </>
      }
    >
      <WhenBand ev={ev} timeZone={timeZone} offsets={eventOffsets(opts, describe.view.columns)} />
      <RecordFields
        collection={collection}
        fields={fields}
        row={editor.row}
        drafts={editor.drafts}
        onChange={editor.setDraft}
        errors={editor.errors}
        disabled={editor.saving}
      />
      <Dialog
        testID="cal-delete-dialog"
        open={confirming}
        title={t("APP", "CAL_DELETE_CONFIRM")}
        message={ev.title}
        confirmLabel={t("APP", "CAL_DELETE")}
        cancelLabel={t("APP", "CAL_CANCEL")}
        destructive
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          void onDelete();
        }}
      />
    </Sheet>
  );
}

/** A device-local `Date` whose wall time is `instant`'s in `timeZone`: the platform pickers' value. */
function wall(instant: number, timeZone: string): Date {
  const p = zonedParts(instant, timeZone);
  return new Date(p.y, p.m - 1, p.d, p.hh, p.mm);
}

export interface MoveSheetProps {
  ev: CalendarEvent;
  opts: CalendarOptions;
  timeZone: string;
  onClose: () => void;
  /**
   * Move: the new start and end, and the event as the sheet opened on it, whose version the write
   * expects (a change made elsewhere meanwhile is a conflict, not overwritten).
   */
  onMove: (start: number, end: number, base: CalendarEvent) => void;
}

/**
 * "Move…": the no-drag path. The date (a picker, or a day either way), the start (the length
 * kept) and the end, each a picker or a step of `snap_minutes`; Move writes `movePatch`'s fields.
 */
export function MoveSheet({ ev: opened, opts, timeZone, onClose, onMove }: MoveSheetProps) {
  const { Sheet, Button, DatePicker, IconButton } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const sans = fontFamilyOf(theme, "sans");
  const { intlLocale } = useI18n();
  const kt = useKitT();
  // The event as the sheet opened on it: the draft starts there, and the write expects its version.
  const [ev] = useState(opened);
  const [draft, setDraft] = useState<MoveDraft>({ start: ev.start, end: ev.end });
  const changed = draft.start !== ev.start || draft.end !== ev.end;
  const day = dayOf(draft.start, timeZone);
  const snap = opts.snap_minutes;
  const minutesOf = (d: Date) => d.getHours() * 60 + d.getMinutes();

  const row = (
    picker: ReactNode,
    steps: { id: string; less: string; more: string; onLess: () => void; onMore: () => void },
    lessIcon = MinusIcon,
    moreIcon = PlusIcon,
  ) => (
    <View style={styles.moveRow}>
      <View style={styles.flex}>{picker}</View>
      <IconButton
        testID={`cal-move-${steps.id}-less`}
        icon={lessIcon}
        label={steps.less}
        onPress={steps.onLess}
      />
      <IconButton
        testID={`cal-move-${steps.id}-more`}
        icon={moreIcon}
        label={steps.more}
        onPress={steps.onMore}
      />
    </View>
  );

  return (
    <Sheet
      testID="cal-move-sheet"
      open
      onClose={onClose}
      title={kt("CAL_MOVE_TITLE")}
      footer={
        <>
          <Button testID="cal-move-cancel" variant="ghost" label={kt("CANCEL")} onPress={onClose} />
          <Button
            testID="cal-move-save"
            variant="primary"
            label={kt("CAL_MOVE_SAVE")}
            disabled={!changed}
            onPress={() => onMove(draft.start, draft.end, ev)}
          />
        </>
      }
    >
      <Text
        testID="cal-move-when"
        style={[styles.moveWhen, { color: c.foreground, fontFamily: sans }]}
      >
        {whenText(draft, intlLocale, timeZone)}
      </Text>
      {row(
        <DatePicker
          testID="cal-move-date"
          label={kt("CAL_DATE")}
          mode="date"
          value={wall(draft.start, timeZone)}
          onChange={(d) =>
            d &&
            setDraft((x) =>
              draftOnDay(x, { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() }, timeZone),
            )
          }
        />,
        {
          id: "day",
          less: kt("CAL_PREV_DAY"),
          more: kt("CAL_NEXT_DAY"),
          onLess: () => setDraft((x) => draftOnDay(x, addDays(day, -1), timeZone)),
          onMore: () => setDraft((x) => draftOnDay(x, addDays(day, 1), timeZone)),
        },
        ChevronLeftIcon,
        ChevronRightIcon,
      )}
      {row(
        <DatePicker
          testID="cal-move-start"
          label={kt("CAL_STARTS")}
          mode="time"
          value={wall(draft.start, timeZone)}
          onChange={(d) =>
            d && setDraft((x) => draftStartAt(x, instantAt(day, minutesOf(d), timeZone)))
          }
        />,
        {
          id: "start",
          less: kt("CAL_EARLIER", { n: snap }),
          more: kt("CAL_LATER", { n: snap }),
          onLess: () => setDraft((x) => draftShift(x, -1, opts)),
          onMore: () => setDraft((x) => draftShift(x, 1, opts)),
        },
      )}
      {row(
        <DatePicker
          testID="cal-move-end"
          label={kt("CAL_ENDS")}
          mode="time"
          value={wall(draft.end, timeZone)}
          onChange={(d) => {
            if (!d) return;
            setDraft((x) => {
              // The end's wall time on the start's day, or the next day when that is not after it.
              const startDay = dayOf(x.start, timeZone);
              const m = minutesOf(d);
              const end =
                m > minuteOfDay(x.start, timeZone)
                  ? instantAt(startDay, m, timeZone)
                  : instantAt(addDays(startDay, 1), m, timeZone);
              return draftEndAt(x, end, opts);
            });
          }}
        />,
        {
          id: "end",
          less: kt("CAL_EARLIER", { n: snap }),
          more: kt("CAL_LATER", { n: snap }),
          onLess: () => setDraft((x) => draftStretch(x, -1, opts)),
          onMore: () => setDraft((x) => draftStretch(x, 1, opts)),
        },
      )}
    </Sheet>
  );
}

export interface MoveDaysSheetProps {
  ev: CalendarEvent;
  onClose: () => void;
  /** Move: the new dates, and the event as the sheet opened on it (its version is expected). */
  onMove: (days: EventDays, base: CalendarEvent) => void;
}

/**
 * "Move…" of an all-day event: its first day (a picker, or a day either way; the length kept)
 * and its last day (a picker, or a day either way; never before the first). Civil days: no zone
 * moves them.
 */
export function MoveDaysSheet({ ev: opened, onClose, onMove }: MoveDaysSheetProps) {
  const { Sheet, Button, DatePicker, IconButton } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const sans = fontFamilyOf(theme, "sans");
  const { intlLocale } = useI18n();
  const kt = useKitT();
  const [ev] = useState(opened);
  const [draft, setDraft] = useState<EventDays | undefined>(ev.days);
  if (!ev.days || !draft) return null;
  const base = ev.days;
  const changed = !sameDays(draft, base);
  const local = (d: CivilDay) => new Date(d.y, d.m - 1, d.d);
  const civil = (d: Date): CivilDay => ({
    y: d.getFullYear(),
    m: d.getMonth() + 1,
    d: d.getDate(),
  });
  const shift = (kind: "move" | "resize-end", n: number) =>
    setDraft((x) => (x ? dragDays(x, kind, n) : x));
  const row = (id: string, picker: ReactNode, onLess: () => void, onMore: () => void) => (
    <View style={styles.moveRow}>
      <View style={styles.flex}>{picker}</View>
      <IconButton
        testID={`cal-move-${id}-less`}
        icon={ChevronLeftIcon}
        label={kt("CAL_PREV_DAY")}
        onPress={onLess}
      />
      <IconButton
        testID={`cal-move-${id}-more`}
        icon={ChevronRightIcon}
        label={kt("CAL_NEXT_DAY")}
        onPress={onMore}
      />
    </View>
  );
  return (
    <Sheet
      testID="cal-move-sheet"
      open
      onClose={onClose}
      title={kt("CAL_MOVE_TITLE")}
      footer={
        <>
          <Button testID="cal-move-cancel" variant="ghost" label={kt("CANCEL")} onPress={onClose} />
          <Button
            testID="cal-move-save"
            variant="primary"
            label={kt("CAL_MOVE_SAVE")}
            disabled={!changed}
            onPress={() => onMove(draft, ev)}
          />
        </>
      }
    >
      <Text
        testID="cal-move-when"
        style={[styles.moveWhen, { color: c.foreground, fontFamily: sans }]}
      >
        {daysText(draft, intlLocale)}
      </Text>
      {row(
        "first",
        <DatePicker
          testID="cal-move-first"
          label={kt("CAL_STARTS")}
          mode="date"
          value={local(draft.first)}
          onChange={(d) =>
            d &&
            setDraft((x) => {
              if (!x) return x;
              const to = civil(d);
              return dragDays(x, "move", daysBetween(x.first, to));
            })
          }
        />,
        () => shift("move", -1),
        () => shift("move", 1),
      )}
      {row(
        "last",
        <DatePicker
          testID="cal-move-last"
          label={kt("CAL_ENDS")}
          mode="date"
          value={local(draft.last)}
          onChange={(d) =>
            d &&
            setDraft((x) => {
              if (!x) return x;
              const to = civil(d);
              return dragDays(x, "resize-end", daysBetween(x.last, to));
            })
          }
        />,
        () => shift("resize-end", -1),
        () => shift("resize-end", 1),
      )}
    </Sheet>
  );
}

export interface NewEventSheetProps {
  day: CivilDay;
  minutes: number;
  /** An all-day event of `day` (the all-day row's tap): no time. */
  allDay?: boolean;
  collection: string;
  schema: SchemaDoc;
  /** The enum values the active chips pin (`prefillFromFilter`): shown, and written with the title. */
  prefill: Record<string, unknown>;
  timeZone: string;
  onClose: () => void;
  onCreate: (title: string, start: number) => void;
}

/**
 * A tap on empty time: the title of the new event, at the tapped time.
 */
export function NewEventSheet({
  day,
  minutes,
  allDay = false,
  collection,
  schema,
  prefill,
  timeZone,
  onClose,
  onCreate,
}: NewEventSheetProps) {
  const { Sheet, Button, TextField } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const sans = fontFamilyOf(theme, "sans");
  const { t, intlLocale } = useI18n();
  const kt = useKitT();
  const [title, setTitle] = useState("");
  const start = instantAt(day, minutes, timeZone);
  const submit = () => {
    if (title.trim()) onCreate(title.trim(), start);
  };
  const section = tableSection(collection);
  const pinned = Object.entries(prefill).filter(([f]) => schema.fields[f]);
  return (
    <Sheet
      testID="cal-new"
      open
      onClose={onClose}
      title={kt("CAL_NEW")}
      footer={
        <>
          <Button testID="cal-new-cancel" variant="ghost" label={kt("CANCEL")} onPress={onClose} />
          <Button
            testID="cal-new-save"
            variant="primary"
            label={kt("CAL_ADD")}
            disabled={!title.trim()}
            onPress={submit}
          />
        </>
      }
    >
      <Text
        testID="cal-new-when"
        style={[styles.moveWhen, { color: c.mutedForeground, fontFamily: sans }]}
      >
        {`${formatDay(day, intlLocale, { weekday: "short", day: "numeric", month: "short" })}, ${allDay ? t("APP", "CAL_ALL_DAY") : formatTime(start, intlLocale, timeZone)}`}
      </Text>
      <TextField
        testID="cal-new-title"
        label={kt("CAL_TITLE")}
        value={title}
        onChangeText={setTitle}
        autoFocus
        onSubmitEditing={submit}
      />
      {pinned.map(([field, value]) => (
        <Text
          key={field}
          testID={`cal-new-prefill-${field}`}
          style={[styles.prefill, { color: c.mutedForeground, fontFamily: sans }]}
        >
          {`${t(section, field)}: ${String(value)}`}
        </Text>
      ))}
    </Sheet>
  );
}

/**
 * The zone label's picker: the device's zone (it follows the device), the common zones, then
 * every zone, each with its offset now. The choice is the provider's (stored under `udc-tz`), so
 * every instant on screen follows it.
 */
export function ZonePicker({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { Picker } = useNativeUiKit();
  const kt = useKitT();
  const tz = useTimezone();
  const clock = useUdcClock();
  const options = useMemo<PickerOption<string>[]>(() => {
    if (!open) return [];
    const at = clock();
    const off = (zone: string) => offsetLabel(offsetMinutes(at, zone));
    const common = COMMON_ZONES as readonly string[];
    return [
      {
        value: BROWSER_TZ,
        label: kt("CAL_ZONE_DEVICE", { zone: tz.browserZone }),
        description: off(tz.browserZone),
      },
      ...[...common, ...allZones().filter((z) => !common.includes(z))].map((zone) => ({
        value: zone,
        // As it reads, so "new york" finds America/New_York.
        label: zone.replace(/_/g, " "),
        description: off(zone),
      })),
    ];
  }, [open, kt, tz.browserZone, clock]);
  return (
    <Picker
      testID="cal-tz"
      open={open}
      onClose={onClose}
      title={kt("CAL_ZONE")}
      options={options}
      value={tz.followsBrowser ? BROWSER_TZ : tz.timeZone}
      searchable
      onSelect={(zone: string) => tz.setTimeZone(zone)}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  band: {
    borderLeftWidth: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    overflow: "hidden",
    marginBottom: 8,
  },
  when: { fontSize: 14, fontWeight: "500", fontVariant: ["tabular-nums"] },
  moveWhen: { fontSize: 15, fontWeight: "600", marginBottom: 8, fontVariant: ["tabular-nums"] },
  moveRow: { flexDirection: "row", alignItems: "flex-end", gap: 4, marginBottom: 8 },
  prefill: { fontSize: 13, marginTop: 8 },
});
