'use client';

import Link from 'next/link';
import { ArrowLeft, Ticket } from 'lucide-react';
import { useGetSoldCoupons } from '@/service/coupons/hook';
import { CURRENCY } from '@/lib/utils';
import { DataTable } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';

export default function SoldCouponsPage() {
  const { soldCoupons, isLoading, isError } = useGetSoldCoupons();
  const rows = (soldCoupons || []) as any[];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        title="Redemption Log"
        description="Every coupon redeemed at your business."
        breadcrumbs={
          <Link
            href="/dashboard/coupons"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors duration-150 hover:text-slate-800 motion-reduce:transition-none"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Back to coupons
          </Link>
        }
      />

      <DataTable<any>
        data={rows}
        isLoading={isLoading}
        loadingRows={5}
        isError={isError}
        errorMessage="Could not load redemptions."
        getRowId={(log) => String(log.id)}
        empty={
          <EmptyState
            icon={Ticket}
            title="No coupons redeemed yet"
            description="Redemptions appear here when customers use your coupons."
          />
        }
        columns={[
          {
            id: 'coupon',
            header: 'Coupon',
            mobile: { role: 'title' },
            cell: (log) => (
              <span className="font-medium text-slate-900">
                {log.title || log.coupon?.title || 'Coupon'}
              </span>
            ),
          },
          {
            id: 'code',
            header: 'Code',
            mobile: { role: 'badge' },
            cell: (log) => (
              <span className="font-mono text-xs text-slate-500">
                {log.code || log.coupon?.code || '—'}
              </span>
            ),
          },
          {
            id: 'customer',
            header: 'Customer',
            hideBelow: 'md',
            mobile: { role: 'subtitle' },
            cell: (log) => (
              <span className="text-slate-600">
                {log.customerName ||
                  log.user?.fullName ||
                  log.user?.email ||
                  '—'}
              </span>
            ),
          },
          {
            id: 'value',
            header: 'Value',
            align: 'right',
            mobile: { role: 'meta', label: 'Value' },
            cell: (log) => (
              <span className="font-semibold tabular-nums text-slate-900">
                {CURRENCY}
                {Number(log.amount ?? log.discountValue ?? 0).toFixed(2)}
              </span>
            ),
          },
          {
            id: 'date',
            header: 'Date',
            mobile: { role: 'meta', label: 'Date' },
            cell: (log) => (
              <span className="whitespace-nowrap text-xs text-slate-500">
                {log.timestamp || log.createdAt
                  ? new Date(
                      log.timestamp || log.createdAt
                    ).toLocaleString('en-GB')
                  : '—'}
              </span>
            ),
          },
        ]}
      />
    </div>
  );
}
