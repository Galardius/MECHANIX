import * as React from 'react';
import {
  createSortedRowModel,
  flexRender,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
  type ColumnDef,
  type RowData,
  type SortingState,
} from '@tanstack/react-table';
import {ArrowDown, ArrowUp, ArrowUpDown} from 'lucide-react';
import {cn} from '@/lib/utils';
import {EmptyState} from '@/components/feedback/EmptyState';

const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
});

export type DataTableFeatures = typeof dataTableFeatures;
export type DataTableColumnDef<TData extends RowData, TValue = unknown> = ColumnDef<
  DataTableFeatures,
  TData,
  TValue
>;

export interface DataTableProps<TData extends RowData> {
  readonly columns: DataTableColumnDef<TData, unknown>[];
  readonly data: readonly TData[];
  readonly onRowClick?: (row: TData) => void;
  readonly renderMobileRecord?: (row: TData) => React.ReactNode;
  readonly emptyTitle?: string;
  readonly emptyDescription?: string;
  readonly emptyAction?: React.ReactNode;
  readonly getRowId?: (row: TData) => string;
  readonly caption?: string;
}

export function DataTable<TData extends RowData>({
  columns,
  data,
  onRowClick,
  renderMobileRecord,
  emptyTitle = 'לא נמצאו רשומות להצגה',
  emptyDescription,
  emptyAction,
  getRowId,
  caption,
}: DataTableProps<TData>) {
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const [canScrollMore, setCanScrollMore] = React.useState(false);

  const mutableData = React.useMemo(() => [...data], [data]);

  const table = useTable<DataTableFeatures, TData>({
    features: dataTableFeatures,
    data: mutableData,
    columns,
    state: {sorting},
    onSortingChange: setSorting,
    getRowId,
  });

  const updateScrollCue = React.useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 4) {
      setCanScrollMore(false);
      return;
    }
    const scrolled = Math.abs(el.scrollLeft);
    setCanScrollMore(maxScroll - scrolled > 4);
  }, []);

  React.useEffect(() => {
    updateScrollCue();
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateScrollCue);
    observer.observe(el);
    return () => observer.disconnect();
  }, [updateScrollCue, mutableData.length, columns.length]);

  if (data.length === 0) {
    return (
      <div className="mech-card">
        <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {/* Desktop & Tablet Table View */}
      <div
        className={cn(
          'mech-card mech-card-luminous relative overflow-hidden',
          renderMobileRecord ? 'hidden md:block' : 'block',
        )}
      >
        <div ref={scrollRef} onScroll={updateScrollCue} className="overflow-x-auto">
          <table className="w-full border-collapse text-start text-[length:var(--fs-table)] tabular-nums">
            {caption ? <caption className="sr-only">{caption}</caption> : null}
            <thead className="sticky top-0 z-[1] border-b border-border bg-secondary/75 backdrop-blur-sm text-[length:var(--fs-secondary)] text-muted-foreground">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const sortDir = header.column.getIsSorted();
                    const metaClass = (
                      header.column.columnDef.meta as {className?: string} | undefined
                    )?.className;
                    return (
                      <th
                        key={header.id}
                        scope="col"
                        aria-sort={
                          canSort
                            ? sortDir === 'asc'
                              ? 'ascending'
                              : sortDir === 'desc'
                                ? 'descending'
                                : 'none'
                            : undefined
                        }
                        className={cn(
                          'whitespace-nowrap px-[var(--table-cell-px)] py-2.5 text-start font-semibold',
                          metaClass,
                        )}
                      >
                        {header.isPlaceholder ? null : canSort ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className="inline-flex items-center gap-1.5 text-start font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-ring rounded"
                          >
                            <span>
                              {flexRender(header.column.columnDef.header, header.getContext())}
                            </span>
                            {sortDir === 'asc' ? (
                              <ArrowUp className="h-3.5 w-3.5 text-[var(--interactive-fg)]" strokeWidth={2} />
                            ) : sortDir === 'desc' ? (
                              <ArrowDown className="h-3.5 w-3.5 text-[var(--interactive-fg)]" strokeWidth={2} />
                            ) : (
                              <ArrowUpDown className="h-3.5 w-3.5 opacity-55" strokeWidth={1.75} />
                            )}
                          </button>
                        ) : (
                          flexRender(header.column.columnDef.header, header.getContext())
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                  onKeyDown={
                    onRowClick
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onRowClick(row.original);
                          }
                        }
                      : undefined
                  }
                  tabIndex={onRowClick ? 0 : undefined}
                  className={cn(
                    'transition-colors duration-[var(--duration-fast)]',
                    onRowClick &&
                      'cursor-pointer hover:bg-secondary/55 focus-visible:bg-accent/50 focus-visible:outline-none',
                  )}
                >
                  {row.getAllCells().map((cell) => {
                    const metaClass = (
                      cell.column.columnDef.meta as {className?: string} | undefined
                    )?.className;
                    return (
                      <td
                        key={cell.id}
                        className={cn(
                          'h-[var(--table-row-h)] px-[var(--table-cell-px)] py-[var(--table-cell-py)] align-middle',
                          metaClass,
                        )}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {canScrollMore ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 end-0 w-8 bg-gradient-to-r from-card/90 to-transparent"
          />
        ) : null}
      </div>

      {/* Mobile Compact Record List */}
      {renderMobileRecord ? (
        <div className="space-y-2.5 md:hidden">
          {table.getRowModel().rows.map((row) => (
            <div key={row.id}>{renderMobileRecord(row.original)}</div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
