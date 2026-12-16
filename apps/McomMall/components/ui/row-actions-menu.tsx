"use client"

import * as React from "react"
import { MoreHorizontal, type LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export interface RowActionItem {
  label: string
  icon?: LucideIcon
  onSelect: () => void
  variant?: "default" | "destructive" | "brand"
  disabled?: boolean
  separatorBefore?: boolean
}

export interface RowActionsMenuProps {
  items: RowActionItem[]
  label?: string
  align?: "start" | "center" | "end"
  triggerClassName?: string
  className?: string
}

export function RowActionsMenu({
  items,
  label = "Open row actions",
  align = "end",
  triggerClassName,
  className,
}: RowActionsMenuProps) {
  if (items.length === 0) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          className={cn(
            "text-slate-500 hover:bg-slate-100 hover:text-slate-800",
            triggerClassName
          )}
        >
          <MoreHorizontal aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        className={cn(
          "dashboard-theme z-[1100] min-w-[170px] rounded-xl border-slate-200 p-1 shadow-lg",
          className
        )}
      >
        {items.map((item, index) => {
          const Icon = item.icon
          return (
            <React.Fragment key={`${item.label}-${index}`}>
              {item.separatorBefore && index > 0 && (
                <DropdownMenuSeparator className="my-1 bg-slate-100" />
              )}
              <DropdownMenuItem
                disabled={item.disabled}
                onSelect={item.onSelect}
                className={cn(
                  "cursor-pointer rounded-lg px-2.5 py-2 text-sm focus:bg-slate-100",
                  item.variant === "destructive" &&
                    "text-red-600 focus:bg-red-50 focus:text-red-700",
                  item.variant === "brand" &&
                    "text-orange-600 focus:bg-orange-50 focus:text-orange-700"
                )}
              >
                {Icon && <Icon className="mr-2 size-4 shrink-0" aria-hidden="true" />}
                {item.label}
              </DropdownMenuItem>
            </React.Fragment>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
