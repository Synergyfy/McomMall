"use client"

import * as React from "react"
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"

type ModalSize = "sm" | "md" | "lg" | "xl" | "2xl"

const modalSizeClasses: Record<ModalSize, string> = {
  sm: "sm:max-w-[400px]",
  md: "sm:max-w-[520px]",
  lg: "sm:max-w-[680px]",
  xl: "sm:max-w-[840px]",
  "2xl": "sm:max-w-[1024px]",
}

const sheetClasses =
  "inset-x-0 bottom-0 top-auto left-0 right-0 translate-x-0 translate-y-0 w-full max-w-full rounded-b-none rounded-t-2xl border-x-0 border-b-0 max-h-[92dvh] data-[state=open]:slide-in-from-bottom-4 data-[state=closed]:slide-out-to-bottom-4 sm:inset-x-auto sm:left-1/2 sm:right-auto sm:top-1/2 sm:bottom-auto sm:translate-x-[-50%] sm:translate-y-[-50%] sm:rounded-2xl sm:border-x sm:border-b sm:max-h-[85dvh]"

const centeredClasses = "max-h-[90dvh] sm:max-h-[85dvh]"

export interface ModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  icon?: React.ReactNode
  size?: ModalSize
  footer?: React.ReactNode
  children: React.ReactNode
  /** Prevent closing while an action is running. */
  loading?: boolean
  className?: string
  bodyClassName?: string
  hideClose?: boolean
  mobileVariant?: "sheet" | "centered"
}

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  icon,
  size = "md",
  footer,
  children,
  loading = false,
  className,
  bodyClassName,
  hideClose = false,
  mobileVariant = "sheet",
}: ModalProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (loading && !next) return
        onOpenChange(next)
      }}
    >
      <DialogContent
        showCloseButton={false}
        className={cn(
          "dashboard-theme flex flex-col gap-0 overflow-hidden rounded-2xl border-slate-200 bg-white p-0 text-slate-900 shadow-xl duration-200 motion-reduce:animate-none",
          mobileVariant === "sheet" ? sheetClasses : centeredClasses,
          modalSizeClasses[size],
          className
        )}
      >
        <div className="flex shrink-0 items-start gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          {icon && (
            <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600 ring-1 ring-orange-100">
              {icon}
            </div>
          )}
          <DialogHeader className="flex-1 gap-1 text-left">
            <DialogTitle className="pr-8 text-base font-semibold leading-snug text-slate-900 sm:text-lg">
              {title}
            </DialogTitle>
            {description && (
              <DialogDescription className="text-sm leading-relaxed text-slate-500">
                {description}
              </DialogDescription>
            )}
          </DialogHeader>
          {!hideClose && (
            <DialogClose asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Close dialog"
                disabled={loading}
                className="-mr-1.5 -mt-1 shrink-0 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              >
                <X aria-hidden="true" />
              </Button>
            </DialogClose>
          )}
        </div>

        <div
          className={cn(
            "min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6",
            bodyClassName
          )}
        >
          {children}
        </div>

        {footer && (
          <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-end sm:px-6 sm:pb-4">
            {footer}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

export interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  variant?: "default" | "destructive"
  loading?: boolean
  onConfirm: () => void
  icon?: LucideIcon
  trigger?: React.ReactNode
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "default",
  loading = false,
  onConfirm,
  icon,
  trigger,
}: ConfirmDialogProps) {
  const isDestructive = variant === "destructive"
  const Icon = icon ?? (isDestructive ? AlertTriangle : Info)

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (loading && !next) return
        onOpenChange(next)
      }}
    >
      {trigger && <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>}
      <AlertDialogContent className="dashboard-theme w-[calc(100%-2rem)] max-w-md gap-0 overflow-hidden rounded-2xl border-slate-200 bg-white p-0 text-slate-900 shadow-xl duration-200 motion-reduce:animate-none">
        <div className="p-5 sm:p-6">
          <div className="flex items-start gap-3.5">
            <div
              className={cn(
                "flex size-10 shrink-0 items-center justify-center rounded-xl ring-1",
                isDestructive
                  ? "bg-red-50 text-red-600 ring-red-100"
                  : "bg-orange-50 text-orange-600 ring-orange-100"
              )}
              aria-hidden="true"
            >
              <Icon className="size-5" strokeWidth={1.75} />
            </div>
            <AlertDialogHeader className="flex-1 gap-1.5 text-left">
              <AlertDialogTitle className="text-base font-semibold leading-snug text-slate-900 sm:text-lg">
                {title}
              </AlertDialogTitle>
              {description && (
                <AlertDialogDescription className="text-sm leading-relaxed text-slate-500">
                  {description}
                </AlertDialogDescription>
              )}
            </AlertDialogHeader>
          </div>

          <AlertDialogFooter className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialogCancel asChild>
              <Button
                type="button"
                variant="outline"
                disabled={loading}
                className="w-full sm:w-auto"
              >
                {cancelLabel}
              </Button>
            </AlertDialogCancel>
            <Button
              type="button"
              variant={isDestructive ? "destructive" : "default"}
              loading={loading}
              onClick={(event) => {
                event.preventDefault()
                onConfirm()
              }}
              className="w-full sm:w-auto"
            >
              {confirmLabel}
            </Button>
          </AlertDialogFooter>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export interface StatusDialogAction {
  label: string
  onClick?: () => void
  icon?: LucideIcon
  loading?: boolean
  disabled?: boolean
  variant?: React.ComponentProps<typeof Button>["variant"]
}

export interface StatusDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  variant?: "success" | "error" | "info"
  title: string
  description?: string
  primaryAction?: StatusDialogAction
  secondaryAction?: StatusDialogAction
  tertiaryAction?: StatusDialogAction
}

const statusStyles = {
  success: {
    tile: "bg-emerald-50 text-emerald-600 ring-emerald-100",
    icon: CheckCircle2,
  },
  error: {
    tile: "bg-red-50 text-red-600 ring-red-100",
    icon: XCircle,
  },
  info: {
    tile: "bg-orange-50 text-orange-600 ring-orange-100",
    icon: Info,
  },
} as const

function StatusActionButton({
  action,
  prominent,
}: {
  action: StatusDialogAction
  prominent?: boolean
}) {
  const Icon = action.icon
  return (
    <Button
      type="button"
      variant={action.variant ?? (prominent ? "default" : "outline")}
      loading={action.loading}
      disabled={action.disabled}
      onClick={action.onClick}
      className="w-full sm:w-auto"
    >
      {Icon && <Icon aria-hidden="true" />}
      {action.label}
    </Button>
  )
}

export function StatusDialog({
  open,
  onOpenChange,
  variant = "success",
  title,
  description,
  primaryAction,
  secondaryAction,
  tertiaryAction,
}: StatusDialogProps) {
  const styles = statusStyles[variant]
  const Icon = styles.icon

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="dashboard-theme flex max-h-[90dvh] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden rounded-2xl border-slate-200 bg-white p-0 text-slate-900 shadow-xl duration-200 motion-reduce:animate-none sm:max-w-[420px]"
      >
        <div className="relative flex flex-col items-center px-5 pb-5 pt-7 text-center sm:px-6 sm:pb-6">
          <DialogClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Close dialog"
              className="absolute right-3 top-3 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            >
              <X aria-hidden="true" />
            </Button>
          </DialogClose>

          <div
            className={cn(
              "mb-4 flex size-14 items-center justify-center rounded-2xl ring-1",
              styles.tile
            )}
            aria-hidden="true"
          >
            <Icon className="size-7" strokeWidth={1.75} />
          </div>

          <DialogHeader className="items-center gap-1.5 text-center">
            <DialogTitle className="text-lg font-semibold leading-snug text-slate-900">
              {title}
            </DialogTitle>
            {description && (
              <DialogDescription className="max-w-sm text-sm leading-relaxed text-slate-500">
                {description}
              </DialogDescription>
            )}
          </DialogHeader>

          {(primaryAction || secondaryAction || tertiaryAction) && (
            <div className="mt-6 flex w-full flex-col gap-2">
              {primaryAction && (
                <StatusActionButton action={primaryAction} prominent />
              )}
              {secondaryAction && (
                <StatusActionButton action={secondaryAction} />
              )}
              {tertiaryAction && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={tertiaryAction.onClick}
                  disabled={tertiaryAction.disabled}
                  className="w-full text-slate-500 hover:text-slate-800"
                >
                  {tertiaryAction.icon && <tertiaryAction.icon aria-hidden="true" />}
                  {tertiaryAction.label}
                </Button>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
