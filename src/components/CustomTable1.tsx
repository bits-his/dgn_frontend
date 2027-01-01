import React from "react";
import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import PropTypes from "prop-types";
import { Card } from "./ui/card";
import { cn } from "@/lib/utils";

type CustomTableColumnMeta = {
  hideOnMobile?: boolean
  hideOnDesktop?: boolean
  mobilePrimary?: boolean
  mobileFull?: boolean
  mobileOrder?: number
  className?: string
  headerClassName?: string
  cellClassName?: string
}

export interface CustomTable1Props<TData = any> {
  data: TData[];
  columns: ColumnDef<TData, any>[];
  filter?: boolean;
  selection?: boolean;
  loading?: boolean;
  pagination?: boolean;
  card?: boolean;
  renderMobileCard?: (row: TData) => React.ReactNode;
}

export default function CustomTable1<TData = any>({
  data: initialData,
  columns,
  selection = false,
  loading = false,
  pagination: showPagination = true,
  card = false,
  renderMobileCard,
}: CustomTable1Props<TData>) {
  const [rowSelection, setRowSelection] = React.useState({});
  const [sorting, setSorting] = React.useState<any[]>([]);
  const [pagination, setPagination] = React.useState({
    pageIndex: 0,
    pageSize: 50,
  });

  const table = useReactTable({
    data: initialData,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    enableRowSelection: selection,
    state: {
      rowSelection,
      sorting,
      pagination,
    },
    onRowSelectionChange: setRowSelection,
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
  });

  const renderPagination = (isMobile = false) => {
    if (!showPagination) return null;
    return (
      <div
        className={cn(
          selection ? "justify-between" : "justify-end",
          "flex items-center p-3 border-t border-zinc-200/80 bg-zinc-50/40 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-400"
        )}
      >
        {selection && (
          <div className="hidden flex-1 text-sm text-slate-500 lg:flex dark:text-slate-400">
            {table.getFilteredSelectedRowModel().rows.length} of{" "}
            {table.getFilteredRowModel().rows.length} row(s) selected.
          </div>
        )}
        <div className="flex w-full items-center gap-4 lg:gap-8 lg:w-fit justify-between lg:justify-end">
          <div className="hidden items-center gap-2 lg:flex">
            <Label htmlFor="rows-per-page" className="text-sm font-medium">
              Rows per page
            </Label>
            <Select
              value={`${table.getState().pagination.pageSize}`}
              onValueChange={(value) => {
                table.setPageSize(Number(value));
              }}
            >
              <SelectTrigger className="w-20" id={isMobile ? "rows-per-page-mobile" : "rows-per-page"}>
                <SelectValue
                  placeholder={table.getState().pagination.pageSize}
                />
              </SelectTrigger>
              <SelectContent side="top">
                {[10, 25, 50, 100].map((pageSize) => (
                  <SelectItem key={pageSize} value={`${pageSize}`}>
                    {pageSize}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex w-fit items-center justify-center text-xs sm:text-sm font-medium">
            Page {table.getState().pagination.pageIndex + 1} of{" "}
            {Math.max(1, table.getPageCount())}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Button
              variant="outline"
              className="hidden h-8 w-8 p-0 lg:flex"
              onClick={() => table.setPageIndex(0)}
              disabled={!table.getCanPreviousPage()}
            >
              <span className="sr-only">Go to first page</span>
              <ChevronsLeftIcon className="size-4" />
            </Button>
            <Button
              variant="outline"
              className="size-8"
              size="icon"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              <span className="sr-only">Go to previous page</span>
              <ChevronLeftIcon className="size-4" />
            </Button>
            <Button
              variant="outline"
              className="size-8"
              size="icon"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
            >
              <span className="sr-only">Go to next page</span>
              <ChevronRightIcon className="size-4" />
            </Button>
            <Button
              variant="outline"
              className="hidden size-8 lg:flex"
              size="icon"
              onClick={() => table.setPageIndex(table.getPageCount() - 1)}
              disabled={!table.getCanNextPage()}
            >
              <span className="sr-only">Go to last page</span>
              <ChevronsRightIcon className="size-4" />
            </Button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="p-0">
      {/* Mobile Card View: active only when card={true} on viewports below md */}
      {card && (
        <div className="md:hidden space-y-2">
          {loading && (
            <div className="p-8 text-center rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-xs">
              <Loader2 className="animate-spin inline-block size-5 text-zinc-500" />
            </div>
          )}
          {!loading && (table.getRowModel().rows?.length ? (
            table.getRowModel().rows.map((row) =>
              renderMobileCard ? (
                <React.Fragment key={row.id}>
                  {renderMobileCard(row.original)}
                </React.Fragment>
              ) : (
              (() => {
                const cells = row.getVisibleCells().filter((cell) => {
                  const meta = cell.column.columnDef.meta as CustomTableColumnMeta | undefined
                  return !meta?.hideOnMobile
                })
                const actionCell = cells.find(
                  (cell) => cell.column.id === "actions" || cell.column.id === "action",
                )
                const selectCell = cells.find((cell) => cell.column.id === "select")
                const dataCells = cells.filter(
                  (cell) =>
                    cell.column.id !== "actions" &&
                    cell.column.id !== "action" &&
                    cell.column.id !== "select",
                )
                const primaryCell =
                  dataCells.find(
                    (cell) =>
                      (cell.column.columnDef.meta as CustomTableColumnMeta | undefined)
                        ?.mobilePrimary,
                  ) || dataCells[0]
                const orderedSecondary = dataCells
                  .filter((cell) => cell.id !== primaryCell?.id)
                  .slice()
                  .sort((a, b) => {
                    const aOrder = (a.column.columnDef.meta as CustomTableColumnMeta | undefined)?.mobileOrder
                    const bOrder = (b.column.columnDef.meta as CustomTableColumnMeta | undefined)?.mobileOrder
                    if (aOrder == null && bOrder == null) return 0
                    return (aOrder ?? 999) - (bOrder ?? 999)
                  })
                const secondaryCells = [
                  ...orderedSecondary.filter(
                    (cell) =>
                      !(cell.column.columnDef.meta as CustomTableColumnMeta | undefined)?.mobileFull,
                  ),
                  ...orderedSecondary.filter(
                    (cell) =>
                      Boolean(
                        (cell.column.columnDef.meta as CustomTableColumnMeta | undefined)?.mobileFull,
                      ),
                  ),
                ]
                const headerGroup = table.getHeaderGroups()[0]
                const headerTitleFor = (columnId: string, fallback: unknown) => {
                  const matchingHeader = headerGroup?.headers.find((h) => h.column.id === columnId)
                  if (matchingHeader) {
                    return flexRender(
                      matchingHeader.column.columnDef.header,
                      matchingHeader.getContext(),
                    )
                  }
                  return typeof fallback === "string" ? fallback : String(columnId)
                }

                return (
              <div
                key={row.id}
                className="rounded-lg border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2.5 py-2 shadow-xs"
              >
                <div className="flex items-start gap-2">
                  {selectCell ? (
                    <div className="pt-0.5">
                      {flexRender(selectCell.column.columnDef.cell, selectCell.getContext())}
                    </div>
                  ) : null}
                  <div className="min-w-0 flex-1">
                    {primaryCell ? (
                      <div className="text-sm">
                        {flexRender(
                          primaryCell.column.columnDef.cell,
                          primaryCell.getContext(),
                        )}
                      </div>
                    ) : null}
                    {secondaryCells.length ? (
                      <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1.5">
                        {secondaryCells.map((cell) => {
                          const content = flexRender(cell.column.columnDef.cell, cell.getContext())
                          if (content == null || content === false || content === "") return null
                          const meta = cell.column.columnDef.meta as CustomTableColumnMeta | undefined
                          return (
                            <div
                              key={cell.id}
                              className={cn("min-w-0", meta?.mobileFull && "col-span-2")}
                            >
                              <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                                {headerTitleFor(cell.column.id, cell.column.columnDef.header)}
                              </p>
                              <div className="mt-0.5 min-w-0 text-xs text-zinc-800">
                                {content}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    ) : null}
                  </div>
                </div>
                {actionCell ? (
                  <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5 border-t border-zinc-100 pt-2 dark:border-zinc-800/60">
                    {flexRender(actionCell.column.columnDef.cell, actionCell.getContext())}
                  </div>
                ) : null}
              </div>
                )
              })()
              )
            )
          ) : (
            <div className="p-8 text-center text-xs text-zinc-400 rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-xs">
              No results found.
            </div>
          ))}

          {/* Pagination for mobile cards */}
          {showPagination && (
            <Card className="p-0 overflow-hidden border border-zinc-200/80 shadow-xs">
              {renderPagination(true)}
            </Card>
          )}
        </div>
      )}

      {/* Desktop/Standard Table */}
      <Card
        className={cn(
          "p-0 overflow-x-auto border border-zinc-200/80 shadow-xs",
          card && "hidden md:block"
        )}
      >
        <Table className="w-full">
          <TableHeader className="bg-zinc-50/90 border-b border-zinc-200/80 dark:bg-zinc-900/90 dark:border-zinc-800">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow
                key={headerGroup.id}
                className="border-b border-zinc-200/80 dark:border-zinc-800 hover:bg-transparent"
              >
                {headerGroup.headers.map((header) => {
                  const meta = header.column.columnDef.meta as CustomTableColumnMeta | undefined
                  if (meta?.hideOnDesktop) return null
                  return (
                    <TableHead
                      key={header.id}
                      colSpan={header.colSpan}
                      className={cn(
                        "h-9 px-3 py-2 text-left align-middle text-xs font-semibold text-zinc-600 dark:text-zinc-300 whitespace-nowrap",
                        meta?.headerClassName,
                        meta?.className,
                      )}
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {loading && (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-24 text-center"
                >
                  <Loader2 className="animate-spin inline-block size-5 text-zinc-500" />
                </TableCell>
              </TableRow>
            )}
            {!loading &&
              (table.getRowModel().rows?.length ? (
                table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    className="border-b border-zinc-100 dark:border-zinc-800 transition-colors hover:bg-zinc-50/60 dark:hover:bg-zinc-900/50"
                  >
                    {row.getVisibleCells().map((cell) => {
                      const meta = cell.column.columnDef.meta as CustomTableColumnMeta | undefined
                      if (meta?.hideOnDesktop) return null
                      return (
                        <TableCell
                          key={cell.id}
                          className={cn(
                            "px-3 py-2 text-xs text-zinc-700 dark:text-zinc-200 align-middle",
                            meta?.cellClassName,
                            meta?.className,
                          )}
                        >
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext()
                          )}
                        </TableCell>
                      )
                    })}
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="h-24 text-center text-xs text-zinc-400"
                  >
                    No results found.
                  </TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>

        {renderPagination(false)}
      </Card>
    </div>
  );
}

CustomTable1.propTypes = {
  data: PropTypes.array.isRequired,
  columns: PropTypes.array.isRequired,
  filter: PropTypes.bool,
  selection: PropTypes.bool,
  loading: PropTypes.bool,
  pagination: PropTypes.bool,
  card: PropTypes.bool,
};
