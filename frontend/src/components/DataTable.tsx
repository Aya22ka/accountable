import {
  columnFilteringFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type Row,
  type RowData,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, Pencil, Search, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";

import { useAddress, type AddressChange } from "../lib/useAddress";
import { EmptyState } from "./EmptyState";
import { LoadFailed } from "./LoadFailed";

export const PAGE_SIZE = 50;

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  columnFilteringFeature,
  globalFilteringFeature,
  filteredRowModel: createFilteredRowModel(),
  filterFns: { includesString: filterFn_includesString },
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
});

export type TableColumn<T> = {
  id: string;
  header: string;
  /** The value shown and searched. Blank values sort last in both directions. */
  value: (row: T) => string | number | null | undefined;
  /** Whether search looks in this column. */
  searchable?: boolean;
  /** Replaces the value when sorting, for orders that aren't alphabetical. */
  sortValue?: (row: T) => number;
  cell?: (row: T) => ReactNode;
  numeric?: boolean;
  /** Tailwind width for columns that need less room than they'd take. */
  width?: string;
};

type Props<T extends RowData> = {
  /** Singular and plural words for the messages, such as "organization". */
  noun: string;
  rows: T[] | undefined;
  /** Why rows is undefined, if reading them failed. */
  error?: unknown;
  onRetry?: () => void;
  columns: TableColumn<T>[];
  defaultSort: { id: string; desc: boolean };
  rowId: (row: T) => number;
  rowName: (row: T) => string;
  rowHref: (row: T) => string;
  onAdd: () => void;
  onEdit: (row: T) => void;
  onDelete: (row: T) => void;
  /** Filters that sit beside the search box, already applied to rows. */
  filters?: (update: (change: AddressChange) => void) => ReactNode;
  /** True when rows is narrowed by those filters. */
  filtered?: boolean;
  /** Address settings to clear along with the search. */
  clearParams?: string[];
};

function compare(a: string | number, b: string | number) {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "en", { sensitivity: "base", numeric: true });
}

function blankToUndefined<V>(value: V | null | undefined | ""): V | undefined {
  return value === null || value === "" ? undefined : (value as V | undefined);
}

type Sorted = false | "asc" | "desc";

function ColumnHeader<T>({
  column,
  sorted,
  onSort,
}: {
  column: TableColumn<T>;
  sorted: Sorted;
  onSort: (id: string) => void;
}) {
  return (
    <th
      scope="col"
      aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
      className={`h-9 px-2.5 text-[13px] font-semibold ${column.numeric ? "text-right" : "text-left"} ${column.width ?? ""}`}
    >
      <button
        type="button"
        onClick={() => onSort(column.id)}
        className={`inline-flex items-center gap-1 rounded ${column.numeric ? "flex-row-reverse" : ""}`}
      >
        {column.header}
        {sorted === "asc" && <ArrowUp size={13} aria-hidden="true" />}
        {sorted === "desc" && <ArrowDown size={13} aria-hidden="true" />}
      </button>
    </th>
  );
}

function DataCell<T>({ column, row, href }: { column: TableColumn<T>; row: T; href?: string }) {
  const shown = column.cell ? column.cell(row) : (column.value(row) ?? "");
  return (
    <td className={`truncate px-2.5 first:rounded-l-[10px] ${column.numeric ? "num text-right text-[13px]" : ""}`}>
      {href === undefined ? (
        shown
      ) : (
        <Link to={href} onClick={(event) => event.stopPropagation()} className="block truncate rounded font-medium">
          {shown}
        </Link>
      )}
    </td>
  );
}

function RowAction({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      className="icon-btn"
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      {children}
    </button>
  );
}

function DataRow<T>({
  row,
  columns,
  href,
  name,
  onEdit,
  onDelete,
}: {
  row: T;
  columns: TableColumn<T>[];
  href: string;
  name: string;
  onEdit: (row: T) => void;
  onDelete: (row: T) => void;
}) {
  const navigate = useNavigate();
  return (
    <tr onClick={() => navigate(href)} className="group h-11 cursor-pointer hover:bg-page">
      {columns.map((column, index) => (
        <DataCell key={column.id} column={column} row={row} href={index === 0 ? href : undefined} />
      ))}
      <td className="rounded-r-[10px] pr-1 text-right whitespace-nowrap">
        <RowAction label={`Edit ${name}`} onClick={() => onEdit(row)}>
          <Pencil size={16} aria-hidden="true" />
        </RowAction>
        <RowAction label={`Delete ${name}`} onClick={() => onDelete(row)}>
          <Trash2 size={16} aria-hidden="true" />
        </RowAction>
      </td>
    </tr>
  );
}

/** What the panel says in place of rows: still loading, nothing yet, or nothing matching. */
function NoRows({
  noun,
  rows,
  error,
  matching,
  narrowed,
  onAdd,
  onClear,
}: {
  noun: string;
  rows: unknown[] | undefined;
  error: unknown;
  matching: number;
  narrowed: boolean;
  onAdd: () => void;
  onClear: () => void;
}) {
  if (rows === undefined) return error ? null : <div className="h-40" aria-busy="true" />;
  if (matching > 0) return null;
  if (narrowed) {
    return (
      <EmptyState message={`No ${noun}s match.`}>
        <button type="button" className="btn btn-secondary" onClick={onClear}>
          Clear search
        </button>
      </EmptyState>
    );
  }
  if (rows.length > 0) return null;
  return (
    <EmptyState message={`No ${noun}s yet. Add the first one.`}>
      <button type="button" className="btn btn-primary" onClick={onAdd}>
        Add {noun}
      </button>
    </EmptyState>
  );
}

function Pager({
  page,
  lastPage,
  matching,
  onPrevious,
  onNext,
}: {
  page: number;
  lastPage: number;
  matching: number;
  onPrevious: () => void;
  onNext: () => void;
}) {
  const first = (page - 1) * PAGE_SIZE + 1;
  return (
    <div className="flex items-center justify-end gap-3 px-2.5 pt-2.5 pb-1">
      <span className="num text-[13px] text-muted">
        {first}-{Math.min(first + PAGE_SIZE - 1, matching)} of {matching}
      </span>
      <button type="button" className="btn btn-secondary" disabled={page <= 1} onClick={onPrevious}>
        Previous
      </button>
      <button type="button" className="btn btn-secondary" disabled={page >= lastPage} onClick={onNext}>
        Next
      </button>
    </div>
  );
}

function readPage(address: URLSearchParams) {
  return Math.max(1, Number.parseInt(address.get("page") ?? "1", 10) || 1);
}

export function DataTable<T extends RowData>({
  noun,
  rows,
  error,
  onRetry = () => undefined,
  columns,
  defaultSort,
  rowId,
  rowName,
  rowHref,
  onAdd,
  onEdit,
  onDelete,
  filters,
  filtered = false,
  clearParams = [],
}: Props<T>) {
  const { params, latest, update } = useAddress();

  function readSort(address: URLSearchParams) {
    const id = address.get("sort");
    return id && columns.some((column) => column.id === id) ? { id, desc: address.get("dir") === "desc" } : defaultSort;
  }

  const search = params.get("q") ?? "";
  const sort = readSort(params);
  const page = readPage(params);
  const searchBox = useRef<HTMLInputElement>(null);

  // The box keeps its own text, because the address updates a moment later and a
  // box fed from it would drop whatever was typed in between. It follows the
  // address only when something else changed it: Clear search, back or forward.
  useEffect(() => {
    const box = searchBox.current;
    if (box && search === (latest.current.get("q") ?? "")) box.value = search;
  }, [search, latest]);

  /** Ascending, then descending. A further click never clears the sort. */
  function toggleSort(id: string) {
    const current = readSort(latest.current);
    const desc = current.id === id ? !current.desc : false;
    update((address) => {
      address.set("sort", id);
      address.set("dir", desc ? "desc" : "asc");
      address.delete("page");
    });
  }

  function setSearch(value: string) {
    update((next) => {
      if (value) next.set("q", value);
      else next.delete("q");
      next.delete("page");
    });
  }

  function clearSearch() {
    update((next) => {
      next.delete("q");
      next.delete("page");
      clearParams.forEach((name) => next.delete(name));
    });
  }

  const columnDefs = useMemo(
    () =>
      columns.map((column) => ({
        id: column.id,
        header: column.header,
        accessorFn: (row: T) => blankToUndefined(column.value(row)),
        sortUndefined: "last" as const,
        sortDescFirst: false,
        sortFn: column.sortValue
          ? (a: Row<typeof features, T>, b: Row<typeof features, T>) =>
              column.sortValue!(a.original) - column.sortValue!(b.original)
          : (a: Row<typeof features, T>, b: Row<typeof features, T>, id: string) =>
              compare(a.getValue<string | number>(id), b.getValue<string | number>(id)),
      })),
    [columns],
  );

  const searchable = useMemo(
    () => new Set(columns.filter((column) => column.searchable).map((column) => column.id)),
    [columns],
  );

  const data = useMemo(() => rows ?? [], [rows]);

  const table = useTable({
    features,
    columns: columnDefs,
    data,
    getRowId: (row) => String(rowId(row)),
    autoResetPageIndex: false,
    globalFilterFn: "includesString",
    getColumnCanGlobalFilter: (column) => searchable.has(column.id),
    state: {
      sorting: [sort],
      globalFilter: search,
      pagination: { pageIndex: page - 1, pageSize: PAGE_SIZE },
    },
    onGlobalFilterChange: () => undefined,
    onPaginationChange: (updater) => {
      const current = { pageIndex: readPage(latest.current) - 1, pageSize: PAGE_SIZE };
      const next = typeof updater === "function" ? updater(current) : updater;
      update((address) => {
        if (next.pageIndex > 0) address.set("page", String(next.pageIndex + 1));
        else address.delete("page");
      });
    },
  });

  const matching = table.getFilteredRowModel().rows.length;
  const lastPage = Math.max(1, Math.ceil(matching / PAGE_SIZE));

  // Deleting the last row on the last page, or an old link, can leave the address
  // past the end, where there'd be no rows and no paging to get back with.
  useEffect(() => {
    if (rows === undefined || page <= lastPage) return;
    update((address) => {
      if (lastPage > 1) address.set("page", String(lastPage));
      else address.delete("page");
    });
  });

  const cells = new Map(columns.map((column) => [column.id, column]));

  return (
    <div className="flex flex-col gap-2.5 px-5 pb-4">
      <div className="flex items-center gap-3">
        <div className="relative w-[320px]">
          <Search size={16} aria-hidden="true" className="absolute top-[11px] left-3 text-muted" />
          <input
            type="search"
            ref={searchBox}
            defaultValue={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={`Search ${noun === "activity" ? "activities" : `${noun}s`}`}
            aria-label={`Search ${noun}s`}
            className="input bg-panel pl-9"
          />
        </div>
        {filters?.(update)}
      </div>

      <div className="panel p-2">
        <LoadFailed keeping={rows !== undefined} error={error} onRetry={onRetry} />

        <NoRows
          noun={noun}
          rows={rows}
          error={error}
          matching={matching}
          narrowed={search !== "" || filtered}
          onAdd={onAdd}
          onClear={clearSearch}
        />

        {matching > 0 && (
          <table className="w-full table-fixed border-separate border-spacing-0">
            <thead>
              <tr>
                {table.getHeaderGroups()[0].headers.map((header) => (
                  <ColumnHeader
                    key={header.id}
                    column={cells.get(header.column.id)!}
                    sorted={header.column.getIsSorted()}
                    onSort={toggleSort}
                  />
                ))}
                <th scope="col" className="w-[84px]">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => (
                <DataRow
                  key={row.id}
                  row={row.original}
                  columns={columns}
                  href={rowHref(row.original)}
                  name={rowName(row.original)}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              ))}
            </tbody>
          </table>
        )}

        {matching > PAGE_SIZE && (
          <Pager
            page={page}
            lastPage={lastPage}
            matching={matching}
            onPrevious={() => table.previousPage()}
            onNext={() => table.nextPage()}
          />
        )}
      </div>
    </div>
  );
}
