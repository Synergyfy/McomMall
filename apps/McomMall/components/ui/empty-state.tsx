import * as React from "react"
import Link from "next/link"
import {
  AlertCircle,
  CheckCircle2,
  Inbox,
  SearchX,
  type LucideIcon,
} from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

export type EmptyStateVariant = "default" | "filtered" | "error" | "success"
export type EmptyStateSize = "sm" | "md" | "lg"

export interface EmptyStateAction {
  label: string
  onClick?: () => void
  href?: string
  icon?: LucideIcon
  variant?: React.ComponentProps<typeof Button>["variant"]
  loading?: boolean
  disabled?: boolean
}

export interface EmptyStateProps {
  icon?: LucideIcon
  title: string
  description?: string
  action?: EmptyStateAction
  secondaryAction?: EmptyStateAction
  variant?: EmptyStateVariant
  size?: EmptyStateSize
  className?: string
  children?: React.ReactNode
}

const variantStyles: Record<
  EmptyStateVariant,
  { tile: string; defaultIcon: LucideIcon }
> = {
  default: {
    tile: "bg-orange-50 text-orange-600 ring-1 ring-orange-100",
    defaultIcon: Inbox,
  },
  filtered: {
    tile: "bg-slate-100 text-slate-500 ring-1 ring-slate-200/70",
    defaultIcon: SearchX,
  },
  error: {
    tile: "bg-red-50 text-red-600 ring-1 ring-red-100",
    defaultIcon: AlertCircle,
  },
  success: {
    tile: "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100",
    defaultIcon: CheckCircle2,
  },
}

const sizeStyles: Record<
  EmptyStateSize,
  {
    wrapper: string
    tile: string
    icon: string
    title: string
    description: string
  }
> = {
  sm: {
    wrapper: "px-4 py-8",
    tile: "size-11 rounded-xl",
    icon: "size-5",
    title: "text-sm font-semibold sm:text-base",
    description: "text-xs sm:text-sm",
  },
  md: {
    wrapper: "px-6 py-12",
    tile: "size-14 rounded-2xl",
    icon: "size-6",
    title: "text-base font-semibold sm:text-lg",
    description: "text-sm",
  },
  lg: {
    wrapper: "px-6 py-16 sm:py-24",
    tile: "size-16 rounded-2xl",
    icon: "size-7",
    title: "text-lg font-semibold sm:text-xl",
    description: "text-sm sm:text-base",
  },
}

function EmptyStateActionButton({
  action,
  prominent,
}: {
  action: EmptyStateAction
  prominent?: boolean
}) {
  const Icon = action.icon
  const variant = action.variant ?? (prominent ? "default" : "outline")
  const content = (
    <>
      {Icon && <Icon aria-hidden="true" />}
      {action.label}
    </>
  )

  if (action.href && !action.onClick) {
    return (
      <Button
        asChild
        variant={variant}
        size="default"
        loading={action.loading}
        className="w-full sm:w-auto"
      >
        <Link href={action.href} aria-disabled={action.disabled || undefined}>
          {content}
        </Link>
      </Button>
    )
  }

  return (
    <Button
      type="button"
      variant={variant}
      size="default"
      loading={action.loading}
      disabled={action.disabled}
      onClick={action.onClick}
      className="w-full sm:w-auto"
    >
      {content}
    </Button>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  variant = "default",
  size = "md",
  className,
  children,
}: EmptyStateProps) {
  const styles = variantStyles[variant]
  const sizes = sizeStyles[size]
  const Icon = icon ?? styles.defaultIcon

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={cn(
        "flex flex-col items-center justify-center text-center animate-in fade-in-0 duration-200 motion-reduce:animate-none",
        sizes.wrapper,
        className
      )}
    >
      <div
        className={cn(
          "mb-3.5 flex shrink-0 items-center justify-center",
          sizes.tile,
          styles.tile
        )}
        aria-hidden="true"
      >
        <Icon className={sizes.icon} strokeWidth={1.75} />
      </div>

      <h3 className={cn("text-slate-900", sizes.title)}>{title}</h3>
      {description && (
        <p className={cn("mt-1.5 max-w-md text-slate-500", sizes.description)}>
          {description}
        </p>
      )}

      {children}

      {(action || secondaryAction) && (
        <div className="mt-5 flex w-full flex-col-reverse items-stretch justify-center gap-2 sm:w-auto sm:flex-row sm:items-center">
          {secondaryAction && (
            <EmptyStateActionButton action={secondaryAction} />
          )}
          {action && <EmptyStateActionButton action={action} prominent />}
        </div>
      )}
    </div>
  )
}
