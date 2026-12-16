"use client"

import * as React from "react"
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Inbox,
} from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { EmptyState } from "@/components/ui/empty-state"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { PaginationBar } from "./pagination-bar"
import { TableSkeleton } from "./table-skeleton"
import type {
  DataTableBreakpoint,
  DataTableColumn,
  DataTableMobileRole,
  DataTableProps,
  DataTableSort,
} from "./types"

const visibility: Record<
  DataTableBreakpoint,
  { table: string; cards: string }
> = {
  sm: { table: "hidden sm:block", cards: "sm:hidden" },
  md: { table: "hidden md:block", cards: "md:hidden" },
  lg: { table: "hidden lg:block", cards: "lg:hidden" },
  xl: { table: "hidden xl:block", cards: "xl:hidden" },
}

const hideBelowClasses: Record<DataTableBreakpoint, string> = {
  sm: "hidden sm:table-cell",
  md: "hidden md:table-cell",
  lg: "hidden lg:table-cell",
  xl: "hidden xl:table-cell",
}

const alignClasses: Record<"left" | "center" | "right", string> = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
}

function resolveMobileRole<T>(
  column: DataTableColumn<T>,
  index: number
): DataTableMobileRole {
  if (column.mobile?.role) return column.mobile.role
  if (index === 0) return "title"
  if (index === 1) return "subtitle"
  return "meta"
}

function getMobileLabel<T>(column: DataTableColumn<T>) {
  if (column.mobile?.label) return column.mobile.label
  if (column.headerLabel) return column.headerLabel
  return typeof column.header === "string" ? column.header : column.id
}

function compareValues(
  a: string | number | Date | null | undefined,
  b: string | number | Date | null | undefined
) {
  if (a == null && b == null) return 0
  if (a == null) return 1
  if (b == null) return -1
  if (a instanceof Date && b instanceof Date) {
    return a.getTime() - b.getTime()
  }
  if (typeof a === "number" && typeof b === "number") {
    return a - b
  }
  return String(a).localeCompare(String(b), undefined, {
    numeric: true,
    sensitivity: "base",
  })
}

export function DataTable<T>({
  data,
  columns,
  getRowId,
  caption,
  isLoading = false,
  loadingRows = 5,
  isError = false,
  errorMessage,
  onRetry,
  empty,
  toolbar,
  selectedIds,
  onSelectionChange,
  bulkActions,
  onRowClick,
  rowActions,
  rowClassName,
  pagination,
  stickyHeader = false,
  density = "comfortable",
  renderMobileRow,
  mobileMode = "cards",
  mobileBreakpoint = "md",
  className,
}: DataTableProps<T>) {
  const [sort, setSort] = React.useState<DataTableSort | null>(null)

  const sortedData = React.useMemo(() => {
    if (!sort) return data
    const column = columns.find(
      (candidate) => (candidate.sortKey ?? candidate.id) === sort.id
    )
    if (!column?.sortValue) return data
    const direction = sort.direction === "asc" ? 1 : -1
    return [...data].sort(
      (a, b) =>
        compareValues(column.sortValue?.(a), column.sortValue?.(b)) * direction
    )
  }, [data, columns, sort])

  const selectable = Boolean(onSelectionChange)
  const selected = selectedIds ?? []
  const selectedSet = React.useMemo(() => new Set(selected), [selected])
  const selectableIds = React.useMemo(
    () => sortedData.map(getRowId),
    [sortedData, getRowId]
  )
  const selectedOnPage = selectableIds.filter((id) => selectedSet.has(id))
  const allSelected =
    selectableIds.length > 0 && selectedOnPage.length === selectableIds.length
  const someSelected = selectedOnPage.length > 0 && !allSelected

  const toggleAll = (checked: boolean | "indeterminate") => {
    if (!onSelectionChange) return
    if (checked === true) {
      onSelectionChange(Array.from(new Set([...selected, ...selectableIds])))
    } else {
      onSelectionChange(selected.filter((id) => !selectableIds.includes(id)))
    }
  }

  const toggleRow = (id: string) => {
    if (!onSelectionChange) return
    onSelectionChange(
      selectedSet.has(id)
        ? selected.filter((selectedId) => selectedId !== id)
        : [...selected, id]
    )
  }

  const handleSort = (column: DataTableColumn<T>) => {
    const id = column.sortKey ?? column.id
    setSort((previous) => {
      if (!previous || previous.id !== id) return { id, direction: "asc" }
      if (previous.direction === "asc") return { id, direction: "desc" }
      return null
    })
  }

  const vis = visibility[mobileBreakpoint]
  const hasRowActions = Boolean(rowActions)
  const hasSelection = selectable
  const isEmpty = !isLoading && !isError && sortedData.length === 0

  const cellPadding = density === "compact" ? "py-2.5" : "py-3.5"

  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm",
        className
      )}
    >
      {toolbar && (
        <div className="border-b border-slate-100 px-4 py-3.5 sm:px-5">
          {toolbar}
        </div>
      )}

      {hasSelection && selected.length > 0 && !isLoading && !isError && (
        <div className="flex flex-wrap items-center gap-2 border-b border-orange-100 bg-orange-50/60 px-4 py-2.5 text-sm animate-in fade-in-0 slide-in-from-top-1 duration-150 motion-reduce:animate-none sm:px-5">
          <span className="font-medium text-orange-900">
            {selected.length} selected
          </span>
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            {bulkActions}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onSelectionChange?.([])}
              className="text-slate-600 hover:bg-orange-100/60 hover:text-slate-800"
            >
              Clear selection
            </Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <TableSkeleton
          rows={loadingRows}
          columns={columns.length + (hasSelection ? 1 : 0) + (hasRowActions ? 1 : 0)}
          mobileMode={mobileMode}
          mobileBreakpoint={mobileBreakpoint}
        />
      ) : isError ? (
        <EmptyState
          variant="error"
          size="sm"
          title="Couldn't load data"
          description={
            errorMessage ??
            "Something went wrong while loading this list. Please try again."
          }
          action={
            onRetry
              ? { label: "Try again", onClick: onRetry, variant: "outline" }
              : undefined
          }
        />
      ) : isEmpty ? (
        empty ?? (
          <EmptyState
            size="sm"
            icon={Inbox}
            title="Nothing here yet"
            description="Items will appear here once they are added."
          />
        )
      ) : (
        <>
          {/* Desktop / tablet table */}
          <div
            className={cn(
              mobileMode === "cards" ? vis.table : "block",
              "w-full"
            )}
          >
            <Table className="min-w-full">
              {caption && <caption className="sr-only">{caption}</caption>}
              <TableHeader
                className={cn(
                  "bg-slate-50/70",
                  stickyHeader && "sticky top-0 z-10 backdrop-blur-sm"
                )}
              >
                <TableRow className="border-b border-slate-200/80 hover:bg-transparent">
                  {hasSelection && (
                    <TableHead className="h-11 w-11 px-4 text-left">
                      <span className="-m-1.5 inline-flex p-1.5">
                        <Checkbox
                          checked={
                            allSelected
                              ? true
                              : someSelected
                                ? "indeterminate"
                                : false
                          }
                          onCheckedChange={toggleAll}
                          aria-label="Select all rows"
                        />
                      </span>
                    </TableHead>
                  )}

                  {columns.map((column) => {
                    const sortId = column.sortKey ?? column.id
                    const isSorted = sort?.id === sortId
                    const sortable = Boolean(
                      column.sortable && column.sortValue
                    )
                    const align = column.align ?? "left"
                    return (
                      <TableHead
                        key={column.id}
                        style={column.width ? { width: column.width } : undefined}
                        aria-sort={
                          sortable
                            ? isSorted
                              ? sort?.direction === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                            : undefined
                        }
                        className={cn(
                          "h-11 whitespace-nowrap px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500",
                          alignClasses[align],
                          column.hideBelow &&
                            hideBelowClasses[column.hideBelow],
                          column.headerClassName
                        )}
                      >
                        {sortable ? (
                          <button
                            type="button"
                            onClick={() => handleSort(column)}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-sm uppercase tracking-wider transition-colors duration-150 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 motion-reduce:transition-none",
                              align === "right" && "flex-row-reverse",
                              align === "center" && "justify-center"
                            )}
                          >
                            {column.header}
                            {isSorted ? (
                              sort?.direction === "asc" ? (
                                <ArrowUp
                                  className="size-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                              ) : (
                                <ArrowDown
                                  className="size-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                              )
                            ) : (
                              <ArrowUpDown
                                className="size-3.5 shrink-0 opacity-50"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        ) : (
                          column.header
                        )}
                      </TableHead>
                    )
                  })}

                  {hasRowActions && (
                    <TableHead className="h-11 w-12 px-4 text-right">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedData.map((row) => {
                  const id = getRowId(row)
                  const isSelected = selectedSet.has(id)
                  return (
                    <TableRow
                      key={id}
                      data-state={isSelected ? "selected" : undefined}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                      tabIndex={onRowClick ? 0 : undefined}
                      onKeyDown={
                        onRowClick
                          ? (event) => {
                              if (
                                event.key === "Enter" &&
                                event.target === event.currentTarget
                              ) {
                                event.preventDefault()
                                onRowClick(row)
                              }
                            }
                          : undefined
                      }
                      className={cn(
                        "border-b border-slate-100 transition-colors duration-150 last:border-0 motion-reduce:transition-none",
                        isSelected
                          ? "bg-orange-50/50 hover:bg-orange-50/60"
                          : "hover:bg-slate-50/70",
                        onRowClick &&
                          "cursor-pointer focus-visible:bg-slate-50 focus-visible:outline-none",
                        rowClassName?.(row)
                      )}
                    >
                      {hasSelection && (
                        <TableCell
                          className="w-11 px-4 py-3"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <span className="-m-1.5 inline-flex p-1.5">
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={() => toggleRow(id)}
                              aria-label="Select row"
                            />
                          </span>
                        </TableCell>
                      )}

                      {columns.map((column) => (
                        <TableCell
                          key={column.id}
                          className={cn(
                            "px-4 text-sm text-slate-700",
                            cellPadding,
                            alignClasses[column.align ?? "left"],
                            column.hideBelow &&
                              hideBelowClasses[column.hideBelow],
                            column.className
                          )}
                        >
                          {column.cell(row)}
                        </TableCell>
                      ))}

                      {hasRowActions && (
                        <TableCell
                          className="px-4 py-2 text-right"
                          onClick={(event) => event.stopPropagation()}
                          onKeyDown={(event) => event.stopPropagation()}
                        >
                          {rowActions?.(row)}
                        </TableCell>
                      )}
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>

          {/* Mobile card layout */}
          {mobileMode === "cards" && (
            <div className={cn("divide-y divide-slate-100", vis.cards)}>
              {sortedData.map((row) => {
                const id = getRowId(row)
                const isSelected = selectedSet.has(id)

                if (renderMobileRow) {
                  return (
                    <div
                      key={id}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                      className={cn(
                        "transition-colors duration-150 motion-reduce:transition-none",
                        isSelected && "bg-orange-50/50",
                        onRowClick && "cursor-pointer active:bg-slate-50"
                      )}
                    >
                      {renderMobileRow(row)}
                    </div>
                  )
                }

                const items = columns
                  .map((column, index) => ({
                    column,
                    role: resolveMobileRole(column, index),
                  }))
                  .filter((item) => item.role !== "hidden")
                const titles = items.filter((item) => item.role === "title")
                const subtitles = items.filter(
                  (item) => item.role === "subtitle"
                )
                const badges = items.filter((item) => item.role === "badge")
                const metas = items.filter((item) => item.role === "meta")
                const actions = items.filter((item) => item.role === "action")

                return (
                  <div
                    key={id}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    tabIndex={onRowClick ? 0 : undefined}
                    onKeyDown={
                      onRowClick
                        ? (event) => {
                            if (
                              event.key === "Enter" &&
                              event.target === event.currentTarget
                            ) {
                              event.preventDefault()
                              onRowClick(row)
                            }
                          }
                        : undefined
                    }
                    className={cn(
                      "p-4 transition-colors duration-150 motion-reduce:transition-none",
                      isSelected && "bg-orange-50/50",
                      onRowClick &&
                        "cursor-pointer active:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none"
                    )}
                  >
                    <div className="flex items-start gap-3">
                      {hasSelection && (
                        <span
                          className="-ml-1 mt-0.5 inline-flex shrink-0 p-1.5"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() => toggleRow(id)}
                            aria-label="Select row"
                          />
                        </span>
                      )}

                      <div className="min-w-0 flex-1">
                        {titles.map(({ column }) => (
                          <div
                            key={column.id}
                            className="break-words text-sm font-semibold text-slate-900"
                          >
                            {column.cell(row)}
                          </div>
                        ))}
                        {subtitles.map(({ column }) => (
                          <div
                            key={column.id}
                            className="mt-0.5 break-words text-sm text-slate-500"
                          >
                            {column.cell(row)}
                          </div>
                        ))}
                        {badges.length > 0 && (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {badges.map(({ column }) => (
                              <React.Fragment key={column.id}>
                                {column.cell(row)}
                              </React.Fragment>
                            ))}
                          </div>
                        )}
                      </div>

                      {actions.length > 0 && (
                        <div
                          className="flex shrink-0 items-center gap-1"
                          onClick={(event) => event.stopPropagation()}
                        >
                          {actions.map(({ column }) => (
                            <React.Fragment key={column.id}>
                              {column.cell(row)}
                            </React.Fragment>
                          ))}
                        </div>
                      )}

                      {hasRowActions && (
                        <div
                          className="flex shrink-0 items-center"
                          onClick={(event) => event.stopPropagation()}
                        >
                          {rowActions?.(row)}
                        </div>
                      )}
                    </div>

                    {metas.length > 0 && (
                      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
                        {metas.map(({ column }) => (
                          <div key={column.id} className="min-w-0">
                            <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                              {getMobileLabel(column)}
                            </dt>
                            <dd className="mt-0.5 break-words text-sm text-slate-700">
                              {column.cell(row)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {pagination && pagination.total > 0 && !isLoading && !isError && (
        <div className="border-t border-slate-100 px-4 py-3.5 sm:px-5">
          <PaginationBar {...pagination} />
        </div>
      )}
    </div>
  )
}

export { TableToolbar } from "./table-toolbar"
export { TableSkeleton } from "./table-skeleton"
export { PaginationBar } from "./pagination-bar"
export { RowActionsMenu } from "@/components/ui/row-actions-menu"
export type {
  DataTableColumn,
  DataTableProps,
  DataTablePagination,
  DataTableSort,
  DataTableAlign,
  DataTableMobileRole,
  DataTableBreakpoint,
  DataTableDensity,
} from "./types"
export type { TableToolbarProps } from "./table-toolbar"
export type { PaginationBarProps } from "./pagination-bar"
export type { RowActionItem, RowActionsMenuProps } from "@/components/ui/row-actions-menu"
