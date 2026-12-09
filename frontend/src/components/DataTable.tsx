// The Organizations, Contacts and Deals tables (TAB-1 to TAB-7): search across text columns as you type,
// sort by clicking a heading, 50 rows a page, and all three kept in the URL.
import {
  columnFilteringFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type ColumnDef,
  type PaginationState,
  type SortingState,
  type Updater,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { formatRange } from "../lib/format";
import { Button } from "./Button";
import { inputClass } from "./Fields";
import styles from "./DataTable.module.css";

export const PAGE_SIZE = 50;

export interface Column<T> {
  id: string;
  header: string;
  /** The value to sort and search on. null sorts last. */
  value: (row: T) => string | number | null;
  cell?: (row: T) => ReactNode;
  align?: "left" | "right";
  /** Included in the search box (text columns). */
  searchable?: boolean;
  /** The text to search, when it differs from the sort value (such as a stage's name). */
  search?: (row: T) => string | null;
  mono?: boolean;
  /** Sort descending on the first click (dates, money). */
  descFirst?: boolean;
}

interface DataTableProps<T extends { id: number }> {
  rows: T[];
  columns: Column<T>[];
  noun: { one: string; many: string };
  /** The table's accessible name, such as "Contacts". */
  label: string;
  onOpen: (row: T) => void;
  actions?: (row: T) => ReactNode;
  toolbar?: ReactNode;
  /** Shown when there are no records at all (not when a search finds none). */
  empty?: ReactNode;
  defaultSort?: { id: string; desc: boolean };
  searchPlaceholder?: string;
}

const features = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  rowSortingFeature,
  rowPaginationFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
});

function apply<T>(updater: Updater<T>, previous: T): T {
  return typeof updater === "function" ? (updater as (old: T) => T)(previous) : updater;
}

function compare(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "en", { sensitivity: "base", numeric: true });
}

/** Reads and writes the table's search, sort and page in the URL (TAB-6). */
export function useTableUrlState(defaultSort?: { id: string; desc: boolean }) {
  const [params, setParams] = useSearchParams();
  const search = params.get("q") ?? "";
  const sortParam = params.get("sort");
  const sorting: SortingState = sortParam
    ? [{ id: sortParam.replace(/^-/, ""), desc: sortParam.startsWith("-") }]
    : defaultSort
      ? [defaultSort]
      : [];
  const page = Math.max(1, Number(params.get("page") ?? "1") || 1);

  const update = useCallback(
    (changes: Record<string, string | null>, replace = false) => {
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          for (const [key, value] of Object.entries(changes)) {
            if (value === null || value === "") next.delete(key);
            else next.set(key, value);
          }
          return next;
        },
        { replace },
      );
    },
    [setParams],
  );

  return { search, sorting, page, update };
}

function DataTableInner<T extends { id: number }>({
  rows,
  columns,
  noun,
  label,
  onOpen,
  actions,
  toolbar,
  empty,
  defaultSort,
  searchPlaceholder,
}: DataTableProps<T>) {
  const { search: searchInUrl, sorting, page, update } = useTableUrlState(defaultSort);
  // The search box keeps its own text, so fast typing never loses a key while the URL catches up. It takes the URL's
  // value only when the URL changes from outside, such as the browser's Back button.
  const [search, setSearch] = useState(searchInUrl);
  // Values written to the URL that it hasn't caught up with yet. While typing, the URL passes through each in turn.
  const written = useRef<string[]>([]);
  useEffect(() => {
    const index = written.current.indexOf(searchInUrl);
    if (index >= 0) {
      written.current = written.current.slice(index + 1);
    } else {
      written.current = [];
      setSearch(searchInUrl);
    }
  }, [searchInUrl]);
  const searchable = useMemo(
    () => new Map(columns.filter((c) => c.searchable || c.search).map((c) => [c.id, c.search ?? c.value])),
    [columns],
  );

  const columnDefs = useMemo<ColumnDef<typeof features, T, unknown>[]>(
    () =>
      columns.map((column) => ({
        id: column.id,
        accessorFn: (row: T) => column.value(row) ?? undefined,
        header: column.header,
        sortUndefined: "last" as const,
        sortDescFirst: column.descFirst ?? false,
        sortFn: (a, b, id) => compare(a.getValue(id), b.getValue(id)),
        enableGlobalFilter: !!(column.searchable || column.search),
      })),
    [columns],
  );

  const pagination: PaginationState = { pageIndex: page - 1, pageSize: PAGE_SIZE };

  const table = useTable({
    features,
    columns: columnDefs,
    data: rows,
    getRowId: (row: T) => String(row.id),
    state: { globalFilter: search, sorting, pagination },
    onGlobalFilterChange: (updater: Updater<string>) => {
      const next = apply(updater, search);
      setSearch(next);
      written.current.push(next);
      update({ q: next, page: null }, true);
    },
    onSortingChange: (updater: Updater<SortingState>) => {
      const next = apply(updater, sorting)[0];
      update({ sort: next ? `${next.desc ? "-" : ""}${next.id}` : null, page: null });
    },
    onPaginationChange: (updater: Updater<PaginationState>) => {
      const next = apply(updater, pagination);
      update({ page: next.pageIndex > 0 ? String(next.pageIndex + 1) : null });
    },
    globalFilterFn: (row, columnId, filterValue) => {
      const text = searchable.get(columnId);
      if (!text) return false;
      const value = text(row.original);
      return value != null && String(value).toLowerCase().includes(String(filterValue).toLowerCase());
    },
    getColumnCanGlobalFilter: (column) => searchable.has(column.id),
    enableSortingRemoval: false,
    autoResetPageIndex: false,
  });

  const total = table.getFilteredRowModel().rows.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageIndex = Math.min(page - 1, pageCount - 1);
  const pageRows = table.getRowModel().rows;
  const first = total === 0 ? 0 : pageIndex * PAGE_SIZE + 1;
  const last = Math.min(total, (pageIndex + 1) * PAGE_SIZE);
  const byId = new Map(columns.map((c) => [c.id, c]));

  return (
    <div className={styles.wrap}>
      <div className={styles.toolbar}>
        <div className={styles.search}>
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            className={inputClass}
            aria-label={`Search ${noun.many}`}
            placeholder={searchPlaceholder ?? `Search ${noun.many}`}
            value={search}
            onChange={(event) => table.setGlobalFilter(event.target.value)}
          />
        </div>
        {toolbar}
      </div>
      {rows.length === 0 && empty ? (
        empty
      ) : (
        <>
          <div className={styles.scroller}>
            <table className={styles.table} aria-label={label}>
              <thead>
                {table.getHeaderGroups().map((group) => (
                  <tr key={group.id}>
                    {group.headers.map((header) => {
                      const column = byId.get(header.column.id)!;
                      const direction = header.column.getIsSorted();
                      const Icon = direction === "asc" ? ArrowUp : direction === "desc" ? ArrowDown : ArrowUpDown;
                      return (
                        <th
                          key={header.id}
                          className={column.align === "right" ? styles.right : undefined}
                          aria-sort={direction === "asc" ? "ascending" : direction === "desc" ? "descending" : "none"}
                        >
                          <button
                            type="button"
                            className={`${styles.sortButton} ${direction ? styles.sorted : ""}`}
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            {column.header}
                            <Icon size={13} aria-hidden="true" style={{ opacity: direction ? 1 : 0.45 }} />
                          </button>
                        </th>
                      );
                    })}
                    {actions && (
                      <th className={styles.actions}>
                        <span className="visually-hidden">Actions</span>
                      </th>
                    )}
                  </tr>
                ))}
              </thead>
              <tbody>
                {pageRows.map((row) => (
                  <TableRow
                    key={row.id}
                    record={row.original}
                    columns={columns}
                    onOpen={onOpen}
                    actions={actions}
                  />
                ))}
              </tbody>
            </table>
          </div>
          {total === 0 && (
            <p className={styles.empty} role="status">
              {search ? `No ${noun.many} match "${search}"` : `No ${noun.many} to show`}
            </p>
          )}
          <div className={styles.footer}>
            <span aria-live="polite" data-testid="table-count">
              {formatRange(first, last, total)}
            </span>
            <Button
              size="small"
              variant="secondary"
              onClick={() => table.setPageIndex(pageIndex - 1)}
              disabled={pageIndex === 0}
            >
              Previous
            </Button>
            <span>
              Page {pageIndex + 1} of {pageCount}
            </span>
            <Button
              size="small"
              variant="secondary"
              onClick={() => table.setPageIndex(pageIndex + 1)}
              disabled={pageIndex >= pageCount - 1}
            >
              Next
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

interface TableRowProps<T> {
  record: T;
  columns: Column<T>[];
  onOpen: (row: T) => void;
  actions?: (row: T) => ReactNode;
}

function TableRowInner<T>({ record, columns, onOpen, actions }: TableRowProps<T>) {
  return (
    <tr
      onClick={(event) => {
        // Links and buttons in the row do their own thing.
        if ((event.target as HTMLElement).closest("a, button")) return;
        onOpen(record);
      }}
    >
      {columns.map((column) => (
        <td
          key={column.id}
          className={[column.align === "right" && styles.right, column.mono && styles.mono].filter(Boolean).join(" ")}
        >
          {column.cell ? column.cell(record) : (column.value(record) ?? "–")}
        </td>
      ))}
      {actions && (
        <td className={styles.actions}>
          <span className={styles.actionsInner}>{actions(record)}</span>
        </td>
      )}
    </tr>
  );
}

const TableRow = memo(TableRowInner) as typeof TableRowInner;

export const DataTable = DataTableInner;
export const nameLinkClass = styles.nameLink;
