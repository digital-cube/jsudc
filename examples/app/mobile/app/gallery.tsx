import { useI18n, useNativeUiKit, useToast } from "@jsudc/react-native";
import { Plus, Star, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { Page, Section } from "../src/ui";

const CITIES = ["Beograd", "Novi Sad", "Niš", "Kragujevac", "Subotica", "Čačak"].map((c) => ({
  value: c,
  label: c,
}));

/**
 * The kit gallery: every primitive of `@jsudc/react-native`'s default kit with live state, in
 * the theme in effect (Settings switches it), so a change to the kit is seen on the device.
 */
export default function Gallery() {
  const { t } = useI18n();
  const kit = useNativeUiKit();
  const toast = useToast();
  const [text, setText] = useState("Delta Holding");
  const [search, setSearch] = useState("");
  const [on, setOn] = useState(true);
  const [checked, setChecked] = useState<boolean | "mixed">("mixed");
  const [view, setView] = useState("cards");
  const [chips, setChips] = useState<string[]>(["Beograd"]);
  const [sheet, setSheet] = useState(false);
  const [menu, setMenu] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [picker, setPicker] = useState(false);
  const [city, setCity] = useState<string | null>("Beograd");
  const [date, setDate] = useState<Date | null>(new Date(2026, 10, 30, 10, 30));
  const [employees, setEmployees] = useState(500);
  return (
    <Page testID="gallery">
      <Section title="Button · IconButton">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <kit.Button testID="kit-button" label="Primary" variant="primary" onPress={() => {}} />
          <kit.Button label="Outline" variant="outline" onPress={() => {}} />
          <kit.Button label="Ghost" variant="ghost" onPress={() => {}} />
          <kit.Button label="Danger" variant="danger" icon={Trash2} onPress={() => {}} />
          <kit.Button label="Small" size="sm" icon={Plus} onPress={() => {}} />
          <kit.Button label="Loading" loading onPress={() => {}} />
          <kit.Button label="Disabled" disabled onPress={() => {}} />
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <kit.IconButton icon={Star} label="Star" onPress={() => {}} />
          <kit.IconButton icon={Star} label="Starred" selected onPress={() => {}} />
          <kit.IconButton icon={Trash2} label="Delete" variant="danger" onPress={() => {}} />
        </View>
      </Section>
      <Section title="TextField">
        <kit.TextField label="Name" value={text} onChangeText={setText} clearable />
        <kit.TextField
          accessibilityLabel="Search"
          placeholder="Naziv, PIB, MB, grad…"
          value={search}
          onChangeText={setSearch}
          search
        />
        <kit.TextField label="PIB" value="12" onChangeText={() => {}} error="9 digits" />
      </Section>
      <Section title="Switch · Checkbox · Segmented">
        <kit.Switch label="Send reminder" value={on} onValueChange={setOn} />
        <kit.Checkbox label="All that match" checked={checked} onChange={setChecked} />
        <kit.Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: "cards", label: "Cards" },
            { value: "table", label: "Table" },
            { value: "map", label: "Map" },
          ]}
        />
      </Section>
      <Section title="Chip">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {chips.map((c) => (
            <kit.Chip
              key={c}
              label={`Grad: ${c}`}
              selected
              onRemove={() => setChips(chips.filter((x) => x !== c))}
              removeLabel="Remove"
            />
          ))}
          <kit.Chip label="Aktivna" tone="success" />
          <kit.Chip label="Stale" tone="warning" />
          <kit.Chip label="Error" tone="danger" />
          <kit.Chip label="Info" tone="info" />
          <kit.Chip label="Filters" icon={Plus} onPress={() => setChips([...chips, "Niš"])} />
        </View>
      </Section>
      <Section title="Sheet · Menu · Dialog · Picker · Toast">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <kit.Button label="Sheet" variant="outline" onPress={() => setSheet(true)} />
          <kit.Button label="Menu" variant="outline" onPress={() => setMenu(true)} />
          <kit.Button label="Dialog" variant="outline" onPress={() => setDialog(true)} />
          <kit.Button label={city ?? "Picker"} variant="outline" onPress={() => setPicker(true)} />
          <kit.Button
            testID="kit-toast"
            label="Toast"
            variant="outline"
            onPress={() =>
              toast.show({
                message: "Saved",
                tone: "success",
                action: { label: "Undo", onPress: () => {} },
              })
            }
          />
        </View>
      </Section>
      <Section title="DatePicker · Slider">
        <kit.DatePicker label="Start" value={date} onChange={setDate} mode="datetime" clearable />
        <kit.Slider
          label={`Employees · ${employees}`}
          value={employees}
          onValueChange={setEmployees}
          minimumValue={0}
          maximumValue={5000}
          step={50}
        />
      </Section>
      <Section title="Spinner · Skeleton">
        <View style={{ flexDirection: "row", gap: 16, alignItems: "center" }}>
          <kit.Spinner />
          <kit.Spinner size="large" label={t("MOBILE", "GALLERY")} />
        </View>
        <kit.Skeleton width="80%" height={18} />
        <kit.Skeleton width="55%" height={18} />
      </Section>

      <kit.Sheet
        open={sheet}
        onClose={() => setSheet(false)}
        title="Filters"
        footer={
          <kit.Button label="Show 63 results" variant="primary" onPress={() => setSheet(false)} />
        }
      >
        <kit.Segmented
          label="Active"
          value="any"
          onChange={() => {}}
          options={[
            { value: "any", label: "Any" },
            { value: "yes", label: "Yes" },
            { value: "no", label: "No" },
          ]}
        />
      </kit.Sheet>
      <kit.Menu
        open={menu}
        onClose={() => setMenu(false)}
        title="Delta Holding"
        items={[
          { key: "open", label: "Details", onPress: () => setMenu(false) },
          { key: "star", label: "Star", icon: Star, onPress: () => setMenu(false) },
          {
            key: "delete",
            label: "Delete",
            icon: Trash2,
            destructive: true,
            onPress: () => setMenu(false),
          },
        ]}
      />
      <kit.Dialog
        open={dialog}
        title="Delete 3 rows?"
        message="This cannot be undone."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        destructive
        onConfirm={() => setDialog(false)}
        onCancel={() => setDialog(false)}
      />
      <kit.Picker
        open={picker}
        onClose={() => setPicker(false)}
        title="City"
        options={CITIES}
        value={city}
        searchable
        onSelect={(v: string) => {
          setCity(v);
          setPicker(false);
        }}
      />
    </Page>
  );
}
