import type * as React from "react"

export type DataTableAlign = "left" | "center" | "right"

export type DataTableMobileRole =
  | "title"
  | "subtitle"
  | "badge"
  | "meta"
  | "action"
  | "hidden"

export type DataTableBreakpoint = "sm" | "md" | "lg" | "xl"

export type DataTableDensity = "comfortable" | "compact"

export interface DataTableMobileConfig {
  role?: DataTableMobileRole
  /** Label shown above the value in the mobile card layout. */
  label?: string
}

export interface DataTableColumn<T> {
  id: string
  header: React.ReactNode
  /** Plain-text fallback used for mobile labels / accessibility. */
  headerLabel?: string
  cell: (row: T) => React.ReactNode
  align?: DataTableAlign
  width?: string
  className?: string
  headerClassName?: string
  /** Hides this column below the given breakpoint on desktop. */
  hideBelow?: DataTableBreakpoint
  /** How this column appears in the mobile card layout. */
  mobile?: DataTableMobileConfig
  /** Enables client-side sorting when `sortValue` is provided. */
  sortable?: boolean
  sortKey?: string
  sortValue?: (row: T) => string | number | Date | null | undefined
}

export interface DataTableSort {
  id: string
  direction: "asc" | "desc"
}

export interface DataTablePagination {
  page: number
  pageSize: number
  total: number
  totalPages?: number
  onPageChange: (page: number) => void
  onPageSizeChange?: (pageSize: number) => void
  pageSizeOptions?: number[]
  itemLabel?: string
}

export interface DataTableProps<T> {
  data: T[]
  columns: DataTableColumn<T>[]
  getRowId: (row: T) => string
  caption?: string

  isLoading?: boolean
  loadingRows?: number
  isError?: boolean
  errorMessage?: string
  onRetry?: () => void
  /** Rendered when the table has no rows. Defaults to a compact EmptyState. */
  empty?: React.ReactNode

  toolbar?: React.ReactNode

  selectedIds?: string[]
  onSelectionChange?: (ids: string[]) => void
  bulkActions?: React.ReactNode

  onRowClick?: (row: T) => void
  rowActions?: (row: T) => React.ReactNode
  rowClassName?: (row: T) => string

  pagination?: DataTablePagination
  stickyHeader?: boolean
  density?: DataTableDensity
  /** Override the mobile card content entirely. */
  renderMobileRow?: (row: T) => React.ReactNode
  /** Cards (default) or horizontal scroll for dense/editor tables. */
  mobileMode?: "cards" | "scroll"
  mobileBreakpoint?: DataTableBreakpoint
  className?: string
}
