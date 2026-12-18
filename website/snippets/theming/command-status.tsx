import { Command, CommandInput, CommandItem, CommandList, CommandStatus } from "@jsudc/react/ui";
import { useState } from "react";

type Company = { id: string; name: string };

// The host searches on its server; the list shows the hits and the status line says how far.
export function CompanyPicker({
  hits,
  total,
  loading,
}: {
  hits: readonly Company[];
  total: number;
  loading: boolean;
}) {
  const [q, setQ] = useState("");
  return (
    // #region command
    <Command
      label="Company"
      shouldFilter={false}
      search={q}
      onSearchChange={setQ}
      checkPosition="end"
      homeEnd="input"
    >
      <CommandInput />
      <CommandList>
        {hits.map((c) => (
          <CommandItem key={c.id} value={c.id}>
            {c.name}
          </CommandItem>
        ))}
      </CommandList>
      <CommandStatus>
        {loading ? "Searching…" : `The first ${hits.length} of ${total}`}
      </CommandStatus>
    </Command>
    // #endregion command
  );
}
