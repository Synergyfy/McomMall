'use client';

import React, { useState } from 'react';
import { PlusCircle, Download } from 'lucide-react';
import { useGetCoupons, useDeleteCoupon } from '@/service/coupons/hook';
import { DashboardCoupon } from '@/app/dashboard/component/DashboardMarketingCards';
import { toast } from 'sonner';
import { Coupon } from '@/service/coupons/types';
import { useRouter } from 'next/navigation';
import { useCapability } from '@/components/capability/CapabilityProvider';
import { UsageMeter } from '@/components/capability/UsageMeter';
import { CapabilityLockedNotice } from '@/components/capability/CapabilityLockedNotice';
import { QuotaLockedBadge } from '@/components/capability/QuotaLockedBadge';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { ConfirmDialog } from '@/components/ui/modal';
import { EmptyState } from '@/components/ui/empty-state';
import { PaginationBar } from '@/components/ui/data-table';
import { NoCouponsEmpty } from '@/components/dashboard/empty-states';

export default function CouponsPage() {
  const router = useRouter();
  const capability = useCapability('coupons');
  const [page, setPage] = useState(1);
  const pageSize = 15;
  const { coupons, meta, isLoading, isError } = useGetCoupons(page, pageSize);
  const deleteCoupon = useDeleteCoupon();
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [selectedCouponId, setSelectedCouponId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteClick = (couponId: string) => {
    setSelectedCouponId(couponId);
    setIsDeleteDialogOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!selectedCouponId) return;
    setIsDeleting(true);
    try {
      await deleteCoupon(selectedCouponId);
      setIsDeleteDialogOpen(false);
      setSelectedCouponId(null);
      toast.success('Coupon deleted successfully');
    } catch {
      toast.error('Failed to delete coupon. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleEditClick = (coupon: Coupon) => {
    router.push(`/dashboard/coupons/edit/${coupon.id}`);
  };

  const handleExport = () => {
    if (!coupons) return;

    const escapeCsvValue = (
      value: string | number | boolean | null | undefined
    ): string => {
      const stringValue = String(value ?? '');
      if (
        stringValue.includes(',') ||
        stringValue.includes('"') ||
        stringValue.includes('\n')
      ) {
        return `"${stringValue.replace(/"/g, '""')}"`;
      }
      return stringValue;
    };

    const headers = [
      'ID',
      'Code',
      'Title',
      'Description',
      'Source',
      'Discount Type',
      'Value',
      'Usage Limit',
      'Per User Limit',
      'Status',
      'Expires At',
      'Created At',
    ];

    const csvContent = [
      headers.join(','),
      ...coupons.map(c =>
        [
          escapeCsvValue(c.id),
          escapeCsvValue(c.code),
          escapeCsvValue(c.title),
          escapeCsvValue(c.description),
          escapeCsvValue(c.sourceType),
          escapeCsvValue(c.discountType),
          escapeCsvValue(c.discountValue),
          escapeCsvValue(c.usageLimit),
          escapeCsvValue(c.perUserLimit),
          escapeCsvValue(c.status),
          escapeCsvValue(
            c.expiresAt ? new Date(c.expiresAt).toISOString() : 'Never'
          ),
          escapeCsvValue(c.created_at),
        ].join(',')
      ),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', 'coupons_export.csv');
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const totalItems = meta?.totalItems ?? coupons?.length ?? 0;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <PageHeader
        title="Coupons"
        description="Create and manage discount coupons for your customers."
        breadcrumbs={<span>Home &gt; Dashboard</span>}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={handleExport}
              disabled={!coupons || coupons.length === 0}
              className="w-full sm:w-auto"
            >
              <Download aria-hidden="true" /> Export
            </Button>
            <Button
              type="button"
              onClick={() => router.push('/dashboard/coupons/new')}
              disabled={!capability.canCreate}
              className="w-full sm:w-auto"
            >
              <PlusCircle aria-hidden="true" /> Add new coupon
            </Button>
          </>
        }
      />

      <div>
        <UsageMeter resource="coupons" />
      </div>

      {!capability.allowed ? (
        <CapabilityLockedNotice resource="coupons" />
      ) : (
        <>
          {!capability.canCreate && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
              You have reached your coupon limit. Delete a coupon or upgrade
              your plan to add another.
            </p>
          )}

          {isLoading ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <div
                  key={index}
                  className="h-48 space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
                >
                  <div className="h-4 w-1/3 rounded-md bg-slate-200/70 animate-pulse motion-reduce:animate-none" />
                  <div className="h-3 w-2/3 rounded-md bg-slate-200/50 animate-pulse motion-reduce:animate-none" />
                  <div className="h-24 rounded-xl bg-slate-100 animate-pulse motion-reduce:animate-none" />
                </div>
              ))}
            </div>
          ) : isError ? (
            <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm">
              <EmptyState
                variant="error"
                title="Couldn't load coupons"
                description="Something went wrong while loading your coupons. Please try again."
              />
            </div>
          ) : coupons && coupons.length > 0 ? (
            <>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {coupons.map(coupon => (
                  <div
                    key={coupon.id}
                    className={
                      coupon.quotaLocked
                        ? 'relative opacity-50 grayscale'
                        : 'relative'
                    }
                  >
                    {coupon.quotaLocked ? (
                      <div className="absolute right-3 top-3 z-10">
                        <QuotaLockedBadge />
                      </div>
                    ) : null}
                    <div
                      className={
                        coupon.quotaLocked ? 'pointer-events-none' : undefined
                      }
                    >
                      <DashboardCoupon
                        coupon={coupon}
                        onEdit={() => handleEditClick(coupon)}
                        onDelete={() => handleDeleteClick(coupon.id)}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {totalItems > 0 && (
                <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-sm sm:px-5">
                  <PaginationBar
                    page={meta?.currentPage ?? page}
                    pageSize={pageSize}
                    total={totalItems}
                    totalPages={meta?.totalPages}
                    onPageChange={setPage}
                    itemLabel="coupons"
                  />
                </div>
              )}
            </>
          ) : (
            <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm">
              <NoCouponsEmpty
                onCreate={() => router.push('/dashboard/coupons/new')}
                showAction={capability.canCreate}
                className="py-12 sm:py-16"
              />
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={isDeleteDialogOpen}
        onOpenChange={setIsDeleteDialogOpen}
        title="Delete coupon?"
        description="This action cannot be undone. This will permanently delete the coupon."
        confirmLabel="Delete"
        variant="destructive"
        loading={isDeleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
