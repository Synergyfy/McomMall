"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { SelectField } from "@/components/ui/select-field"
import {
  Pagination,
  PaginationContent,
  PaginationItem,
} from "@/components/ui/pagination"
import type { DataTablePagination } from "./types"

type PageItem = number | "ellipsis"

function getPageItems(current: number, total: number): PageItem[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, index) => index + 1)
  }

  const pages = new Set<number>([1, total, current, current - 1, current + 1])
  if (current <= 3) {
    pages.add(2)
    pages.add(3)
    pages.add(4)
  }
  if (current >= total - 2) {
    pages.add(total - 1)
    pages.add(total - 2)
    pages.add(total - 3)
  }

  const sorted = Array.from(pages)
    .filter((page) => page >= 1 && page <= total)
    .sort((a, b) => a - b)

  const items: PageItem[] = []
  let previous = 0
  for (const page of sorted) {
    if (previous && page - previous > 1) items.push("ellipsis")
    items.push(page)
    previous = page
  }
  return items
}

export interface PaginationBarProps extends DataTablePagination {
  className?: string
}

export function PaginationBar({
  page,
  pageSize,
  total,
  totalPages: totalPagesProp,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50],
  itemLabel,
  className,
}: PaginationBarProps) {
  const totalPages = Math.max(
    1,
    totalPagesProp ?? Math.max(1, Math.ceil(total / Math.max(1, pageSize)))
  )
  const currentPage = Math.min(Math.max(1, page), totalPages)

  if (total <= 0) return null

  const start = (currentPage - 1) * pageSize + 1
  const end = Math.min(currentPage * pageSize, total)
  const pageItems = getPageItems(currentPage, totalPages)
  const goToPage = (next: number) => {
    if (next < 1 || next > totalPages || next === currentPage) return
    onPageChange(next)
  }

  return (
    <div
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
        className
      )}
    >
      <p className="text-xs text-slate-500">
        Showing{" "}
        <span className="font-medium text-slate-700">
          {start}–{end}
        </span>{" "}
        of <span className="font-medium text-slate-700">{total}</span>
        {itemLabel ? ` ${itemLabel}` : ""}
      </p>

      <div className="flex items-center justify-between gap-2 sm:justify-end">
        {onPageSizeChange && pageSizeOptions.length > 0 && (
          <div className="hidden items-center gap-1.5 sm:flex">
            <span className="text-xs text-slate-500">Rows</span>
            <SelectField
              options={pageSizeOptions.map((option) => ({
                value: String(option),
                label: String(option),
              }))}
              value={String(pageSize)}
              onValueChange={(value) => {
                const next = Number(value)
                if (Number.isFinite(next) && next > 0) onPageSizeChange(next)
              }}
              size="sm"
              fullWidth={false}
              ariaLabel="Rows per page"
              triggerClassName="h-8 w-[72px] data-[size=default]:h-8"
            />
          </div>
        )}

        <span className="text-xs text-slate-500 sm:hidden">
          Page {currentPage} of {totalPages}
        </span>

        <Pagination className="mx-0 w-auto justify-start sm:justify-end">
          <PaginationContent className="gap-1">
            <PaginationItem>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Go to previous page"
                disabled={currentPage <= 1}
                onClick={() => goToPage(currentPage - 1)}
                className="h-10 w-10 transition-colors duration-150 sm:h-8 sm:w-8 motion-reduce:transition-none"
              >
                <ChevronLeft aria-hidden="true" />
              </Button>
            </PaginationItem>

            <div className="hidden items-center gap-1 sm:flex">
              {pageItems.map((item, index) =>
                item === "ellipsis" ? (
                  <PaginationItem key={`ellipsis-${index}`}>
                    <span
                      aria-hidden="true"
                      className="flex size-8 items-center justify-center text-xs text-slate-400"
                    >
                      …
                    </span>
                  </PaginationItem>
                ) : (
                  <PaginationItem key={item}>
                    <Button
                      type="button"
                      variant={item === currentPage ? "outline" : "ghost"}
                      size="icon-sm"
                      aria-label={`Go to page ${item}`}
                      aria-current={item === currentPage ? "page" : undefined}
                      onClick={() => goToPage(item)}
                      className={cn(
                        "h-8 w-8 text-xs font-medium transition-colors duration-150 motion-reduce:transition-none",
                        item === currentPage &&
                          "border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-50 hover:text-orange-700"
                      )}
                    >
                      {item}
                    </Button>
                  </PaginationItem>
                )
              )}
            </div>

            <PaginationItem>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Go to next page"
                disabled={currentPage >= totalPages}
                onClick={() => goToPage(currentPage + 1)}
                className="h-10 w-10 transition-colors duration-150 sm:h-8 sm:w-8 motion-reduce:transition-none"
              >
                <ChevronRight aria-hidden="true" />
              </Button>
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </div>
    </div>
  )
}
