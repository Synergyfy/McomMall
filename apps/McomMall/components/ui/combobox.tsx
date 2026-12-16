"use client"

import * as React from "react"
import { Check, ChevronsUpDown, Loader2 } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

export interface ComboboxOption {
  value: string
  label: string
  description?: string
  icon?: React.ReactNode
  disabled?: boolean
}

export interface ComboboxProps {
  options: ComboboxOption[]
  value?: string
  onChange?: (value: string) => void
  placeholder?: string
  searchPlaceholder?: string
  emptyMessage?: string
  loading?: boolean
  disabled?: boolean
  label?: string
  error?: string
  hint?: string
  size?: "sm" | "md"
  fullWidth?: boolean
  align?: "start" | "center" | "end"
  className?: string
  triggerClassName?: string
  id?: string
  ariaLabel?: string
}

export function Combobox({
  options,
  value,
  onChange,
  placeholder = "Select an option",
  searchPlaceholder = "Search...",
  emptyMessage = "No option found.",
  loading = false,
  disabled = false,
  label,
  error,
  hint,
  size = "md",
  fullWidth = true,
  align = "start",
  className,
  triggerClassName,
  id,
  ariaLabel,
}: ComboboxProps) {
  const [open, setOpen] = React.useState(false)
  const generatedId = React.useId()
  const triggerId = id ?? generatedId
  const selected = options.find((option) => option.value === value)
  const errorId = error ? `${triggerId}-error` : undefined
  const hintId = hint && !error ? `${triggerId}-hint` : undefined

  return (
    <div className={cn("flex flex-col gap-1.5", fullWidth ? "w-full" : "w-auto", className)}>
      {label && (
        <Label htmlFor={triggerId} className="text-sm font-medium text-slate-700">
          {label}
        </Label>
      )}

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={triggerId}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-label={ariaLabel ?? (label ? undefined : placeholder)}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={errorId ?? hintId}
            disabled={disabled || loading}
            className={cn(
              "w-full items-center justify-between gap-2 rounded-[10px] border-slate-200 bg-white px-3 text-sm font-normal text-slate-900 shadow-xs hover:bg-white",
              size === "sm" ? "h-9" : "h-10",
              !selected && "text-slate-400",
              error && "border-red-300 focus-visible:border-red-400",
              triggerClassName
            )}
          >
            <span className="flex min-w-0 items-center gap-2 truncate">
              {selected?.icon}
              <span className="truncate">{selected?.label ?? placeholder}</span>
            </span>
            {loading ? (
              <Loader2
                className="size-4 shrink-0 animate-spin text-slate-400 motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : (
              <ChevronsUpDown className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align={align}
          className="dashboard-theme z-[1100] w-[var(--radix-popover-trigger-width)] min-w-[200px] rounded-xl border-slate-200 p-0 shadow-lg"
        >
          <Command className="rounded-xl bg-white">
            <CommandInput placeholder={searchPlaceholder} />
            <CommandList className="max-h-[260px] overflow-y-auto p-1">
              <CommandEmpty className="py-6 text-center text-sm text-slate-500">
                {loading ? "Loading..." : emptyMessage}
              </CommandEmpty>
              <CommandGroup>
                {options.map((option) => (
                  <CommandItem
                    key={option.value}
                    value={`${option.label} ${option.value}`}
                    disabled={option.disabled}
                    onSelect={() => {
                      onChange?.(option.value)
                      setOpen(false)
                    }}
                    className="cursor-pointer rounded-lg px-2.5 py-2 text-sm data-[selected=true]:bg-orange-50 data-[selected=true]:text-orange-700"
                  >
                    {option.icon}
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate">{option.label}</span>
                      {option.description && (
                        <span className="truncate text-xs text-slate-500">
                          {option.description}
                        </span>
                      )}
                    </div>
                    <Check
                      className={cn(
                        "ml-2 size-4 shrink-0 text-orange-600",
                        value === option.value ? "opacity-100" : "opacity-0"
                      )}
                      aria-hidden="true"
                    />
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {error ? (
        <p id={errorId} className="text-xs text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-slate-500">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
