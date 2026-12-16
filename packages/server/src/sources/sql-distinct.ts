import { type FieldDef, isDistinctArrayType } from "@jsudc/core";
import { type SQL, sql } from "drizzle-orm";
import { dialectOf, type FieldResolver, sqlCastFor } from "./sql.js";

/*
 * `distinct` in SQL, for every SQL source (postgres_jsonb, postgres_table,
 * sqlite_table): one `GROUP BY` over the rows the WHERE selects (the
 * source's base `where`, the row scope and the client's filter, compiled
 * as for `list`), ordered and cut at `limit + 1` so one extra value says
 * `truncated`; and one count of the rows where the field is NULL (what
 * `is_null` selects). The field went through the allowlist before it gets
 * here, so its expressions may be written into the text.
 */

/** What one source hands the builder. */
export interface DistinctSqlArgs {
  /** The `FROM` of the source's `list` (a table, or a table with joins). */
  from: SQL;
  /** The WHERE of the rows to look at: base `where`, row scope and client filter, ANDed. */
  where: SQL;
  field: string;
  def: FieldDef;
  resolve: FieldResolver;
  /**
   * A scalar field's value as the source selects it for a row (`data->'f'`,
   * `to_jsonb(col)`, the SQLite column): one of a group is answered.
   */
  out: SQL;
  /** Trimmed and non-blank, or absent. */
  search?: string | undefined;
  limit: number;
  counts: boolean;
}

/** One row of the values query: the value (`v`) and, when asked, its count (`n`). */
export interface DistinctSqlRow extends Record<string, unknown> {
  v: unknown;
  n?: number | string | null;
}

/** The alias of the array elements (`e` is taken by the filter's own subqueries). */
const EL = sql.raw("__d");
/** The rows the WHERE selects, as `(__rid, __arr)`: the element functions' own columns (`id`) cannot clash. */
const ROWS = sql.raw("__r");

/** The elements of `__r.__arr` joined to each row, the element's text, and its value as served. */
function arrayParts(a: DistinctSqlArgs): { join: SQL; key: SQL; pick: SQL; present: SQL } {
  const dialect = dialectOf(a.resolve);
  const { form } = a.resolve.array(a.field, a.def);
  const arr = sql`${ROWS}.__arr`;
  if (dialect.name === "sqlite") {
    return {
      join: sql`, json_each(CASE WHEN json_type(${arr}) = 'array' THEN ${arr} ELSE '[]' END) AS ${EL}`,
      key: sql`CAST(${EL}.value AS TEXT)`,
      pick: sql`min(${EL}.value)`,
      present: sql`${EL}.type <> 'null'`,
    };
  }
  if (form === "text[]") {
    return {
      join: sql` CROSS JOIN LATERAL unnest(${arr}) AS ${EL}(el)`,
      key: sql`(${EL}.el)::text`,
      pick: sql`to_jsonb((array_agg(${EL}.el))[1])`,
      present: sql`${EL}.el IS NOT NULL`,
    };
  }
  return {
    join: sql` CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(${arr}) = 'array' THEN ${arr} ELSE '[]'::jsonb END) AS ${EL}(el)`,
    key: sql`(${EL}.el #>> '{}')`,
    pick: sql`(array_agg(${EL}.el))[1]`,
    present: sql`jsonb_typeof(${EL}.el) <> 'null'`,
  };
}

/**
 * The order of a group key. Text `lower()` first, then by the text itself,
 * so `apple` comes before `Banana` whatever the database's collation (the
 * test database's is `C`; SQLite has no linguistic one). Numbers, dates and
 * bools by their type.
 */
function orderOf(key: SQL, text: boolean): SQL {
  return text ? sql`lower(${key}) ASC, ${key} ASC` : sql`${key} ASC`;
}

/** The values query: `SELECT v[, n] … GROUP BY key ORDER BY key LIMIT limit + 1`. */
export function distinctValuesSql(a: DistinctSqlArgs): SQL {
  const dialect = dialectOf(a.resolve);
  const sqlite = dialect.name === "sqlite";
  const count = (expr: SQL) =>
    a.counts ? (sqlite ? sql`, count(${expr}) AS n` : sql`, count(${expr})::int AS n`) : sql``;
  if (isDistinctArrayType(a.def.type)) {
    const p = arrayParts(a);
    const { expr: arr } = a.resolve.array(a.field, a.def);
    const search = a.search
      ? sql` AND ${dialect.textMatch(p.key, "contains", a.search, true)}`
      : sql``;
    // An element is counted once per row, however often the row repeats it.
    return sql`SELECT ${p.pick} AS v${count(sql`DISTINCT ${ROWS}.__rid`)}
      FROM (SELECT ${a.resolve.id} AS __rid, ${arr} AS __arr FROM ${a.from} WHERE ${a.where}) AS ${ROWS}${p.join}
      WHERE ${p.present}${search}
      GROUP BY ${p.key}
      ORDER BY ${orderOf(p.key, true)}
      LIMIT ${a.limit + 1}`;
  }
  const cast = sqlCastFor(a.def);
  const text = a.resolve.text(a.field, a.def);
  const key = cast === "text" ? text : a.resolve.typed(a.field, a.def, cast);
  const pick = sqlite ? sql`min(${a.out})` : sql`(array_agg(${a.out}))[1]`;
  const search = a.search
    ? sql` AND ${dialect.textMatch(text, "contains", a.search, true)}`
    : sql``;
  return sql`SELECT ${pick} AS v${count(sql`*`)}
    FROM ${a.from}
    WHERE (${a.where}) AND ${key} IS NOT NULL${search}
    GROUP BY ${key}
    ORDER BY ${orderOf(key, cast === "text")}
    LIMIT ${a.limit + 1}`;
}

/** How many selected rows have no value for the field (`is_null`), as `n`. */
export function distinctNullsSql(
  a: Pick<DistinctSqlArgs, "from" | "where" | "field" | "def" | "resolve">,
): SQL {
  const sqlite = dialectOf(a.resolve).name === "sqlite";
  const n = sqlite ? sql`count(*)` : sql`count(*)::int`;
  return sql`SELECT ${n} AS n FROM ${a.from}
    WHERE (${a.where}) AND (${a.resolve.text(a.field, a.def)} IS NULL)`;
}

/**
 * The answer from the two queries' rows: `serve` turns a selected value into
 * its wire form (the source's own conversion of a stored value).
 */
export function distinctAnswer(
  rows: readonly DistinctSqlRow[],
  nulls: number | null,
  a: Pick<DistinctSqlArgs, "limit" | "counts">,
  serve: (v: unknown) => unknown = (v) => v,
) {
  const values = rows
    .slice(0, a.limit)
    .map((r) =>
      a.counts ? { value: serve(r.v), count: Number(r.n ?? 0) } : { value: serve(r.v) },
    );
  const n = nulls ?? 0;
  return {
    values,
    has_null: n > 0,
    ...(a.counts ? { null_count: n } : {}),
    truncated: rows.length > a.limit,
  };
}
