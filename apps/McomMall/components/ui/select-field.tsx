"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

export interface SelectFieldProps {
  label?: string
  hint?: string
  error?: string
  placeholder?: string
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  options: SelectOption[]
  size?: "sm" | "md"
  fullWidth?: boolean
  disabled?: boolean
  name?: string
  id?: string
  className?: string
  triggerClassName?: string
  ariaLabel?: string
}

export function SelectField({
  label,
  hint,
  error,
  placeholder = "Select an option",
  value,
  defaultValue,
  onValueChange,
  options,
  size = "md",
  fullWidth = true,
  disabled = false,
  name,
  id,
  className,
  triggerClassName,
  ariaLabel,
}: SelectFieldProps) {
  const generatedId = React.useId()
  const selectId = id ?? generatedId
  const errorId = error ? `${selectId}-error` : undefined
  const hintId = hint && !error ? `${selectId}-hint` : undefined

  return (
    <div className={cn("flex flex-col gap-1.5", fullWidth ? "w-full" : "w-auto", className)}>
      {label && (
        <Label
          htmlFor={selectId}
          className="text-sm font-medium text-slate-700"
        >
          {label}
        </Label>
      )}

      <Select
        value={value}
        defaultValue={defaultValue}
        onValueChange={onValueChange}
        disabled={disabled}
        name={name}
      >
        <SelectTrigger
          id={selectId}
          size={size === "sm" ? "sm" : "default"}
          aria-label={ariaLabel ?? (label ? undefined : placeholder)}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={errorId ?? hintId}
          className={cn(
            "flex w-full items-center justify-between gap-2 rounded-[10px] border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-xs transition-[color,box-shadow] duration-150 focus-visible:border-[#ff6904] focus-visible:ring-2 focus-visible:ring-[#ff6904]/20 disabled:cursor-not-allowed disabled:opacity-50 data-[placeholder]:text-slate-400 motion-reduce:transition-none",
            size === "sm"
              ? "h-9 data-[size=sm]:h-9"
              : "h-10 data-[size=default]:h-10",
            error && "border-red-300 focus-visible:border-red-400 focus-visible:ring-red-500/20",
            triggerClassName
          )}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent className="z-[1100] rounded-xl border-slate-200 p-1 shadow-lg">
          {options.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
              disabled={option.disabled}
              className="rounded-lg py-2 pl-2.5 text-sm"
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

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
