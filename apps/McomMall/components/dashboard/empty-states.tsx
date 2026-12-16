import * as React from "react"
import {
  Activity,
  Briefcase,
  CalendarX,
  Gift,
  MessageSquare,
  PackagePlus,
  Plus,
  Receipt,
  SearchX,
  ShoppingBag,
  Sparkles,
  Star,
  Ticket,
  TicketPercent,
  Users,
  Wallet,
} from "lucide-react"

import { EmptyState } from "@/components/ui/empty-state"

interface PresetProps {
  className?: string
  /** When provided, the CTA uses onClick instead of its default href. */
  onCreate?: () => void
  /** Overrides the default destination for the CTA. */
  createHref?: string
  createLabel?: string
  showAction?: boolean
}

function createAction(
  onCreate: (() => void) | undefined,
  createHref: string | undefined,
  label: string
) {
  return {
    label,
    onClick: onCreate,
    href: createHref,
    icon: Plus,
  }
}

export function NoProductsEmpty({
  className,
  onCreate,
  createHref = "/dashboard/store/products/add-product",
  createLabel = "Add your first product",
  showAction = true,
}: PresetProps) {
  return (
    <EmptyState
      className={className}
      icon={PackagePlus}
      title="No products yet"
      description="Add your first product so customers can discover and buy it on McomMall."
      action={
        showAction
          ? createAction(onCreate, createHref, createLabel)
          : undefined
      }
    />
  )
}

export function NoServicesEmpty({
  className,
  onCreate,
  createHref = "/dashboard/services/add-service",
  createLabel = "Add your first service",
  showAction = true,
}: PresetProps) {
  return (
    <EmptyState
      className={className}
      icon={Briefcase}
      title="No services yet"
      description="List a service to start taking bookings from customers near you."
      action={
        showAction
          ? createAction(onCreate, createHref, createLabel)
          : undefined
      }
    />
  )
}

interface NoBookingsEmptyProps extends PresetProps {
  statusLabel?: string
}

export function NoBookingsEmpty({
  className,
  statusLabel,
}: NoBookingsEmptyProps) {
  const filtered = Boolean(statusLabel)
  return (
    <EmptyState
      className={className}
      icon={CalendarX}
      variant={filtered ? "filtered" : "default"}
      title={filtered ? `No ${statusLabel} bookings` : "No bookings yet"}
      description={
        filtered
          ? `There are no bookings with the status "${statusLabel}". Try another filter.`
          : "Bookings will appear here as soon as customers book one of your services."
      }
    />
  )
}

export function NoOrdersEmpty({
  className,
  isMerchant = true,
  onBrowse,
  browseHref = "/marketplace",
}: PresetProps & {
  isMerchant?: boolean
  onBrowse?: () => void
  browseHref?: string
}) {
  return (
    <EmptyState
      className={className}
      icon={ShoppingBag}
      title={isMerchant ? "No orders yet" : "No purchases yet"}
      description={
        isMerchant
          ? "Orders from your storefront will appear here once customers check out."
          : "When you buy something on McomMall, your order history will show up here."
      }
      action={{
        label: isMerchant ? "View products" : "Browse marketplace",
        onClick: onBrowse,
        href: onBrowse ? undefined : isMerchant ? "/dashboard/store/products" : browseHref,
        icon: isMerchant ? PackagePlus : ShoppingBag,
      }}
    />
  )
}

export function NoCouponsEmpty({
  className,
  onCreate,
  createHref = "/dashboard/coupons/new",
  createLabel = "Create your first coupon",
  showAction = true,
}: PresetProps) {
  return (
    <EmptyState
      className={className}
      icon={TicketPercent}
      title="No coupons yet"
      description="Create a coupon to attract new customers and boost repeat purchases."
      action={
        showAction
          ? createAction(onCreate, createHref, createLabel)
          : undefined
      }
    />
  )
}

export function NoVouchersEmpty({
  className,
  onCreate,
  createHref = "/dashboard/vouchers/new",
  createLabel = "Create your first voucher",
  showAction = true,
}: PresetProps) {
  return (
    <EmptyState
      className={className}
      icon={Ticket}
      title="No vouchers yet"
      description="Voucher campaigns you create will appear here once they go live."
      action={
        showAction
          ? createAction(onCreate, createHref, createLabel)
          : undefined
      }
    />
  )
}

export function NoGiftCardsEmpty({
  className,
  onCreate,
  createHref = "/dashboard/gift-card",
  createLabel = "Create a gift card",
  showAction = true,
}: PresetProps) {
  return (
    <EmptyState
      className={className}
      icon={Gift}
      title="No gift cards yet"
      description="Gift cards you issue to customers will appear here."
      action={
        showAction
          ? createAction(onCreate, createHref, createLabel)
          : undefined
      }
    />
  )
}

export function NoMembersEmpty({
  className,
  onCreate,
  createHref = "/dashboard/loyalty/offers/new",
  createLabel = "Create an offer",
  showAction = true,
}: PresetProps) {
  return (
    <EmptyState
      className={className}
      icon={Users}
      title="No loyalty members yet"
      description="Customers who join your loyalty programme will appear here."
      action={
        showAction
          ? createAction(onCreate, createHref, createLabel)
          : undefined
      }
    />
  )
}

export function NoOffersEmpty({
  className,
  onCreate,
  createHref = "/dashboard/loyalty/offers/new",
  createLabel = "Create your first offer",
  showAction = true,
}: PresetProps) {
  return (
    <EmptyState
      className={className}
      icon={Sparkles}
      title="No offers yet"
      description="Reward your loyal customers by creating a points offer."
      action={
        showAction
          ? createAction(onCreate, createHref, createLabel)
          : undefined
      }
    />
  )
}

export function NoMessagesEmpty({ className }: PresetProps) {
  return (
    <EmptyState
      className={className}
      icon={MessageSquare}
      title="No conversations yet"
      description="Messages from customers and partners will show up here."
    />
  )
}

export function NoReviewsEmpty({ className }: PresetProps) {
  return (
    <EmptyState
      className={className}
      icon={Star}
      title="No reviews yet"
      description="Reviews left by customers will appear here once they start coming in."
    />
  )
}

export function NoInvoicesEmpty({ className }: PresetProps) {
  return (
    <EmptyState
      className={className}
      icon={Receipt}
      title="No invoices match your filters"
      description="Try adjusting your search or clearing your filters."
    />
  )
}

export function NoWalletActivityEmpty({ className }: PresetProps) {
  return (
    <EmptyState
      className={className}
      icon={Wallet}
      title="No transactions yet"
      description="Purchases, cashback, refunds, and subscriptions will be recorded here automatically."
    />
  )
}

export function NoActivityEmpty({ className }: PresetProps) {
  return (
    <EmptyState
      className={className}
      icon={Activity}
      title="No activity yet"
      description="Recent account activity will appear here."
    />
  )
}

interface NoResultsEmptyProps {
  className?: string
  title?: string
  description?: string
  onClear?: () => void
  clearHref?: string
  clearLabel?: string
}

export function NoResultsEmpty({
  className,
  title = "No results found",
  description = "Try adjusting your search or filters to find what you're looking for.",
  onClear,
  clearHref,
  clearLabel = "Clear filters",
}: NoResultsEmptyProps) {
  return (
    <EmptyState
      className={className}
      variant="filtered"
      icon={SearchX}
      title={title}
      description={description}
      action={
        onClear || clearHref
          ? {
              label: clearLabel,
              onClick: onClear,
              href: onClear ? undefined : clearHref,
              variant: "outline",
            }
          : undefined
      }
    />
  )
}
