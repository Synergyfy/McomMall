import * as React from "react"

import { cn } from "@/lib/utils"
import type { DataTableBreakpoint } from "./types"

const visibility: Record<
  DataTableBreakpoint,
  { table: string; cards: string }
> = {
  sm: { table: "hidden sm:block", cards: "sm:hidden" },
  md: { table: "hidden md:block", cards: "md:hidden" },
  lg: { table: "hidden lg:block", cards: "lg:hidden" },
  xl: { table: "hidden xl:block", cards: "xl:hidden" },
}

export interface TableSkeletonProps {
  rows?: number
  columns?: number
  mobileMode?: "cards" | "scroll"
  mobileBreakpoint?: DataTableBreakpoint
}

function Bar({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "h-3.5 rounded-md bg-slate-200/70 animate-pulse motion-reduce:animate-none",
        className
      )}
    />
  )
}

export function TableSkeleton({
  rows = 5,
  columns = 5,
  mobileMode = "cards",
  mobileBreakpoint = "md",
}: TableSkeletonProps) {
  const vis = visibility[mobileBreakpoint]
  const mobileRows = Math.min(rows, 3)
  const safeColumns = Math.max(1, columns)

  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading...</span>

      {mobileMode === "cards" && (
        <div className={cn("divide-y divide-slate-100", vis.cards)}>
          {Array.from({ length: mobileRows }).map((_, index) => (
            <div key={index} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 space-y-2">
                  <Bar className="w-1/2 max-w-[180px]" />
                  <Bar className="h-3 w-1/3 max-w-[120px] bg-slate-200/50" />
                </div>
                <div className="size-8 rounded-lg bg-slate-200/60 animate-pulse motion-reduce:animate-none" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Bar className="h-2.5 w-16 bg-slate-200/50" />
                  <Bar className="h-3 w-24" />
                </div>
                <div className="space-y-1.5">
                  <Bar className="h-2.5 w-16 bg-slate-200/50" />
                  <Bar className="h-3 w-24" />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div
        className={cn(
          mobileMode === "cards" ? vis.table : "block",
          "overflow-x-auto"
        )}
      >
        <table className="w-full">
          <thead className="border-b border-slate-200/80 bg-slate-50/70">
            <tr>
              {Array.from({ length: safeColumns }).map((_, index) => (
                <th key={index} className="h-11 px-4 text-left">
                  <Bar className="h-2.5 w-16 bg-slate-200/60" />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {Array.from({ length: rows }).map((_, rowIndex) => (
              <tr key={rowIndex}>
                {Array.from({ length: safeColumns }).map((_, colIndex) => (
                  <td key={colIndex} className="px-4 py-3.5">
                    <Bar
                      className={cn(
                        colIndex === 0 ? "w-4/5 max-w-[220px]" : "w-3/5 max-w-[140px]"
                      )}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
