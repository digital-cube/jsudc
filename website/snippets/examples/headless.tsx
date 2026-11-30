import { useDataViewState, useUdcCollection, useUdcDescribe } from "@jsudc/react/headless";

export function CompaniesTable() {
  const describe = useUdcDescribe("companies");
  const state = useDataViewState("companies", describe.data?.view);
  const rows = useUdcCollection({
    collection: "companies",
    sort: state.sort, // composeFilter(…) adds the search, chips and filter tree as `filter`
    mode: "pages",
    pageLimit: 50,
  });
  // a <table> over describe.data.view.columns and the rows
  return (
    <table>
      <tbody>
        {rows.rows.map((row) => (
          <tr key={row.__meta.id}>{/* a <td> per column */}</tr>
        ))}
      </tbody>
    </table>
  );
}
