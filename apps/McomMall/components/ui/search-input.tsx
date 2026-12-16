"use client"

import * as React from "react"
import { Loader2, Search, X } from "lucide-react"

import { cn } from "@/lib/utils"
import { Input } from "@/components/ui/input"

export interface SearchInputProps
  extends Omit<React.ComponentProps<"input">, "onChange" | "value" | "size"> {
  value: string
  onChange?: (value: string) => void
  /** Called after the user stops typing for `debounceMs` (handy for API searches). */
  onDebouncedChange?: (value: string) => void
  debounceMs?: number
  isLoading?: boolean
  size?: "sm" | "md"
  onClear?: () => void
  containerClassName?: string
}

function SearchInput({
  value,
  onChange,
  onDebouncedChange,
  debounceMs = 300,
  isLoading = false,
  size = "md",
  onClear,
  className,
  containerClassName,
  placeholder = "Search...",
  "aria-label": ariaLabel,
  ...props
}: SearchInputProps) {
  const inputRef = React.useRef<HTMLInputElement>(null)
  const debouncedRef = React.useRef(onDebouncedChange)
  debouncedRef.current = onDebouncedChange
  const isFirstRender = React.useRef(true)

  React.useEffect(() => {
    if (!debouncedRef.current) return
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    const timer = window.setTimeout(() => {
      debouncedRef.current?.(value)
    }, debounceMs)
    return () => window.clearTimeout(timer)
  }, [value, debounceMs])

  const handleClear = () => {
    onChange?.("")
    debouncedRef.current?.("")
    onClear?.()
    inputRef.current?.focus()
  }

  return (
    <div className={cn("relative w-full", containerClassName)}>
      <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
        {isLoading ? (
          <Loader2
            className="size-4 animate-spin motion-reduce:animate-none"
            aria-hidden="true"
          />
        ) : (
          <Search className="size-4" aria-hidden="true" />
        )}
      </span>

      <Input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(event) => onChange?.(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel ?? (typeof placeholder === "string" ? placeholder : "Search")}
        className={cn(
          "h-10 rounded-[10px] border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 [&::-webkit-search-cancel-button]:appearance-none",
          size === "sm" && "h-9 text-sm",
          className
        )}
        {...props}
      />

      {value && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search"
          className="absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-r-[10px] text-slate-400 transition-colors duration-150 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40 motion-reduce:transition-none"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

export { SearchInput }
