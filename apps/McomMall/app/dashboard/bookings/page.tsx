'use client';

import { useState, useMemo, useEffect } from 'react';
import type { FC } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMarkNotificationsAsSeen, useGetNotifications } from '@/service/notifications/hook';
import { ChevronRight, Download } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { SelectField } from '@/components/ui/select-field';
import { StatusBadge } from '@/components/ui/status-badge';
import { PaginationBar } from '@/components/ui/data-table';
import { NoBookingsEmpty } from '@/components/dashboard/empty-states';
import {
  useGetBusinessBookings,
  useApproveBooking,
  useDeclineBooking,
} from '@/service/bookings/hook';
import BookingCard from './component/BookingCard';
import Papa from 'papaparse';

const BookingsPage: FC = () => {
  const approveBookingMutation = useApproveBooking();
  const declineBookingMutation = useDeclineBooking();

  const [days, setDays] = useState<number | undefined>(undefined);
  const { data: bookings, isLoading } = useGetBusinessBookings(days);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const itemsPerPage: number = 4;
  const [selectedBookings, setSelectedBookings] = useState<string[]>([]);

  const searchParams = useSearchParams();
  const statusParam = searchParams.get('status');
  const { newBookingsCount, newBookingIds } = useGetNotifications();
  const { mutate: markAsSeen } = useMarkNotificationsAsSeen();

  useEffect(() => {
    if (newBookingsCount > 0) {
      markAsSeen({ notificationIds: newBookingIds });
    }
  }, [newBookingsCount, newBookingIds, markAsSeen]);

  useEffect(() => {
    setCurrentPage(1);
  }, [days, statusParam]);

  const handleBulkApprove = () => {
    selectedBookings.forEach(id => approveBookingMutation.mutate(id));
    setSelectedBookings([]);
  };

  const handleBulkDecline = () => {
    selectedBookings.forEach(id => declineBookingMutation.mutate(id));
    setSelectedBookings([]);
  };

  const handleExport = () => {
    if (!bookings) return;
    const csv = Papa.unparse(
      bookings.map(booking => ({
        ID: booking.id,
        Service: booking.service.name,
        Customer: booking.user.name,
        Status: booking.status,
        Date: new Date(booking.createdAt).toLocaleDateString(),
        Time: `${new Date(booking.startTime).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })} - ${new Date(booking.endTime).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })}`,
      }))
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', 'bookings.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSelectionChange = (bookingId: string, isSelected: boolean) => {
    setSelectedBookings(prev =>
      isSelected
        ? [...prev, bookingId]
        : prev.filter(id => id !== bookingId)
    );
  };

  const filteredBookings = useMemo(() => {
    if (!bookings) return [];
    if (statusParam) {
      if (statusParam === 'approved') {
        return bookings.filter(
          booking =>
            booking.status === 'confirmed' || booking.status === 'approved'
        );
      }
      return bookings.filter(booking => booking.status === statusParam);
    }
    return bookings;
  }, [bookings, statusParam]);

  const totalPages: number = Math.ceil(
    (filteredBookings?.length || 0) / itemsPerPage
  );

  const paginatedBookings = useMemo(() => {
    if (!filteredBookings) return [];
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    return filteredBookings.slice(startIndex, endIndex);
  }, [currentPage, filteredBookings]);

  const handlePageChange = (page: number): void => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <PageHeader
        title="Business Bookings"
        description="This page displays all your customer bookings. You can approve, decline, or mark them as complete."
        breadcrumbs={
          <span className="inline-flex items-center gap-1">
            <span>Home</span>
            <ChevronRight className="size-3.5" aria-hidden="true" />
            <span className="text-slate-700">Dashboard</span>
          </span>
        }
        actions={
          <Button
            type="button"
            variant="outline"
            onClick={handleExport}
            disabled={!bookings || bookings.length === 0}
            className="w-full sm:w-auto"
          >
            <Download aria-hidden="true" /> Export bookings
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <span>Booking status flow:</span>
        <StatusBadge tone="warning" dot>
          Pending
        </StatusBadge>
        <span aria-hidden="true">→</span>
        <StatusBadge tone="success" dot>
          Approved
        </StatusBadge>
        <span aria-hidden="true">→</span>
        <StatusBadge tone="info" dot>
          Completed
        </StatusBadge>
        <span aria-hidden="true">→</span>
        <StatusBadge tone="danger" dot>
          Cancelled
        </StatusBadge>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <SelectField
          label="Date range"
          options={[
            { value: 'all', label: 'All time' },
            { value: '30', label: 'Last 30 days' },
            { value: '90', label: 'Last 90 days' },
          ]}
          value={days ? String(days) : 'all'}
          onValueChange={value =>
            setDays(value === 'all' ? undefined : Number(value))
          }
          fullWidth={false}
          className="w-full sm:w-[190px]"
        />
        {selectedBookings.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-orange-100 bg-orange-50/60 px-3 py-2 text-sm animate-in fade-in-0 slide-in-from-top-1 duration-150 motion-reduce:animate-none">
            <span className="font-medium text-orange-900">
              {selectedBookings.length} selected
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleBulkApprove}
                loading={approveBookingMutation.isPending}
              >
                Approve selected
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleBulkDecline}
                loading={declineBookingMutation.isPending}
                className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
              >
                Decline selected
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSelectedBookings([])}
                className="text-slate-600"
              >
                Clear selection
              </Button>
            </div>
          </div>
        )}
      </div>

      <main className="space-y-6">
        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
              >
                <div className="h-4 w-1/3 rounded-md bg-slate-200/70 animate-pulse motion-reduce:animate-none" />
                <div className="h-3 w-2/3 rounded-md bg-slate-200/50 animate-pulse motion-reduce:animate-none" />
                <div className="h-20 rounded-xl bg-slate-100 animate-pulse motion-reduce:animate-none" />
              </div>
            ))}
          </div>
        ) : paginatedBookings.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {paginatedBookings.map(booking => (
              <BookingCard
                key={booking.id}
                booking={booking}
                isSelected={selectedBookings.includes(booking.id)}
                onSelectionChange={handleSelectionChange}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm">
            <NoBookingsEmpty
              statusLabel={statusParam ?? undefined}
              className="py-12 sm:py-16"
            />
          </div>
        )}

        {!isLoading && filteredBookings.length > 0 && (
          <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-sm sm:px-5">
            <PaginationBar
              page={currentPage}
              pageSize={itemsPerPage}
              total={filteredBookings.length}
              totalPages={totalPages}
              onPageChange={handlePageChange}
              itemLabel="bookings"
            />
          </div>
        )}
      </main>
    </div>
  );
};

export default BookingsPage;
