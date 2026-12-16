'use client';

import * as React from 'react';
import { useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ChevronRight, MoreHorizontal, Download, MessageSquare } from 'lucide-react';
import { fetchStoreOrders, useGetStoreOrders } from '@/service/store/orders/hook';
import Papa from 'papaparse';
import { useSelector } from 'react-redux';
import { RootState } from '@/service/store/store';
import { useMarkNotificationsAsSeen, useGetNotifications } from '@/service/notifications/hook';
import { type Order as ApiOrder } from '@/service/store/orders/types';
import { Button } from '@/components/ui/button';
import {
  DataTable,
  TableToolbar,
} from '@/components/ui/data-table';
import { Modal } from '@/components/ui/modal';
import { PageHeader } from '@/components/ui/page-header';
import { SearchInput } from '@/components/ui/search-input';
import { StatusBadge } from '@/components/ui/status-badge';
import {
  NoOrdersEmpty,
  NoResultsEmpty,
} from '@/components/dashboard/empty-states';
import { cn } from '@/lib/utils';

// --- Type Definitions ---
type ActualOrderStatus = 'Processing' | 'Shipped' | 'Delivered' | 'Cancelled';
type OrderStatus = 'All' | ActualOrderStatus;
type Order = {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  status: ActualOrderStatus;
  itemCount: number;
  total: number;
  rewardDiscount: number;
  date: string;
  productName: string;
};

// --- HELPER COMPONENTS ---
const formatDate = (dateString: string) => {
  const date = new Date(dateString);
  if (isNaN(date.getTime())) {
    return {
      main: 'Invalid Date',
      sub: 'Last Modified',
    };
  }
  return {
    main: new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(date),
    sub: 'Last Modified', // Or calculate time ago
  };
};

const toUiOrder = (order: ApiOrder): Order => {
  // Map API status to UI status
  const rawStatus = (order.status || 'PENDING').toUpperCase();
  let status: ActualOrderStatus = 'Processing';
  if (rawStatus === 'SHIPPED') status = 'Shipped';
  else if (rawStatus === 'DELIVERED') status = 'Delivered';
  else if (rawStatus === 'CANCELLED') status = 'Cancelled';

  return {
    id: order.id,
    userId: order.user?.id || '',
    customerName: order.user?.name || 'N/A',
    customerEmail: order.user?.email || 'N/A',
    status,
    itemCount:
      order.items?.reduce((acc, item) => acc + (item.quantity || 0), 0) || 0,
    total: Number(order.total) || 0,
    rewardDiscount: Number(order.rewardDiscountApplied) || 0,
    date: order.createdAt,
    productName: order.items?.[0]?.product?.title || 'N/A',
  };
};

const ORDERS_PER_PAGE = 10;

// --- MAIN DASHBOARD COMPONENT ---
export default function OrdersDashboard() {
  const { userRole } = useSelector((state: RootState) => state.auth);
  const [page, setPage] = React.useState(1);
  const { data: ordersPage, isLoading, isError, error, refetch } = useGetStoreOrders({
    page,
    limit: ORDERS_PER_PAGE,
  });
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<OrderStatus>('All');
  const [searchTerm, setSearchTerm] = React.useState('');
  const [selectedRows, setSelectedRows] = React.useState<string[]>([]);
  const [selectedOrder, setSelectedOrder] = React.useState<Order | null>(null);
  const { newOrdersCount, newOrderIds } = useGetNotifications();
  const { mutate: markAsSeen } = useMarkNotificationsAsSeen();

  const isMerchant = userRole !== 'customer';

  useEffect(() => {
    if (newOrdersCount > 0 && isMerchant) {
      markAsSeen({ notificationIds: newOrderIds });
    }
  }, [newOrdersCount, newOrderIds, markAsSeen, isMerchant]);

  const apiOrders = ordersPage?.data;
  const ordersMeta = ordersPage?.meta;

  const orders = useMemo(() => {
    if (!Array.isArray(apiOrders)) return [];
    return apiOrders.map(toUiOrder);
  }, [apiOrders]);

  const filteredOrders = React.useMemo(() => {
    let tempOrders = [...orders];
    if (activeTab !== 'All')
      tempOrders = tempOrders.filter(o => o.status === activeTab);
    if (searchTerm)
      tempOrders = tempOrders.filter(
        o =>
          o.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
          o.customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
          o.productName.toLowerCase().includes(searchTerm.toLowerCase())
      );
    return tempOrders;
  }, [orders, activeTab, searchTerm]);

  const handleBulkAction = (action: string) => {
    if (selectedRows.length === 0) {
      return;
    }
    toast.info(`'${action}' action is not yet implemented.`);
  };

  const buildCsv = (rows: Order[]) =>
    Papa.unparse(
      rows.map(order => ({
        ID: order.id,
        [isMerchant ? 'Customer' : 'Store/Merchant']: order.customerName,
        Email: order.customerEmail,
        Product: order.productName,
        Status: order.status,
        Items: order.itemCount,
        Total: order.total,
        'Reward Discount': order.rewardDiscount,
        Date: order.date,
      }))
    );

  const downloadCsv = (csv: string) => {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', `${isMerchant ? 'sales' : 'purchases'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
  };

  const handleExport = async () => {
    // Export every order, not just the current page.
    const totalItems = ordersMeta?.totalItems ?? orders.length;
    if (totalItems === 0) return;

    try {
      const allOrders = await fetchStoreOrders({
        page: 1,
        limit: totalItems,
      });
      downloadCsv(buildCsv(allOrders.data.map(toUiOrder)));
    } catch {
      toast.error('Could not export orders. Please try again.');
    }
  };

  const handlePageChange = (newPage: number) => {
    const totalPages = ordersMeta?.totalPages ?? 1;
    if (newPage < 1 || newPage > totalPages || newPage === page) return;
    setPage(newPage);
    setSelectedRows([]);
  };

  const TABS: OrderStatus[] = [
    'All',
    'Processing',
    'Shipped',
    'Delivered',
    'Cancelled',
  ];
  const hasActiveSearch = searchTerm.trim().length > 0;

  const orderTone = (status: ActualOrderStatus) => {
    switch (status) {
      case 'Delivered':
        return 'success' as const;
      case 'Shipped':
        return 'warning' as const;
      case 'Cancelled':
        return 'danger' as const;
      default:
        return 'info' as const;
    }
  };

  const orderColumns = [
    {
      id: 'orderId',
      header: 'Order ID',
      hideBelow: 'lg' as const,
      mobile: { role: 'meta' as const, label: 'Order ID' },
      cell: (order: Order) => (
        <span className="font-mono text-xs text-slate-500">
          #{order.id.slice(0, 8)}
        </span>
      ),
    },
    {
      id: 'customer',
      header: isMerchant ? 'Customer' : 'Store',
      mobile: { role: 'subtitle' as const },
      cell: (order: Order) => (
        <div className="flex min-w-0 flex-col">
          <span className="font-medium text-slate-900">
            {order.customerName}
          </span>
          <span className="truncate text-xs text-slate-500">
            {order.customerEmail}
          </span>
        </div>
      ),
    },
    {
      id: 'product',
      header: 'Product',
      mobile: { role: 'title' as const },
      cell: (order: Order) => (
        <span className="font-medium text-slate-900">{order.productName}</span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      mobile: { role: 'badge' as const },
      cell: (order: Order) => (
        <StatusBadge tone={orderTone(order.status)} dot>
          {order.status}
        </StatusBadge>
      ),
    },
    {
      id: 'items',
      header: 'Items',
      align: 'right' as const,
      hideBelow: 'md' as const,
      mobile: { role: 'meta' as const, label: 'Items' },
      cell: (order: Order) => (
        <span className="tabular-nums text-slate-600">{order.itemCount}</span>
      ),
    },
    {
      id: 'rewards',
      header: 'Rewards',
      align: 'right' as const,
      hideBelow: 'lg' as const,
      mobile: { role: 'meta' as const, label: 'Rewards' },
      cell: (order: Order) =>
        order.rewardDiscount > 0 ? (
          <span className="font-medium text-emerald-600">
            −£{order.rewardDiscount.toFixed(2)}
          </span>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
    {
      id: 'total',
      header: 'Total',
      align: 'right' as const,
      sortable: true,
      sortValue: (order: Order) => order.total,
      mobile: { role: 'meta' as const, label: 'Total' },
      cell: (order: Order) => (
        <span className="font-semibold tabular-nums text-slate-900">
          £{order.total.toFixed(2)}
        </span>
      ),
    },
    {
      id: 'date',
      header: 'Date',
      mobile: { role: 'meta' as const, label: 'Date' },
      cell: (order: Order) => (
        <span className="whitespace-nowrap text-xs text-slate-500">
          {formatDate(order.date).main}
        </span>
      ),
    },
  ];

  return (
    <>
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <PageHeader
          title={isMerchant ? 'Sales Dashboard' : 'My Purchases'}
          description={
            isMerchant
              ? 'Track orders from your storefront, update fulfilment status, and export sales.'
              : 'Track your orders and purchases from McomMall businesses.'
          }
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
              disabled={!orders || orders.length === 0}
              className="w-full sm:w-auto"
            >
              <Download aria-hidden="true" /> Export{' '}
              {isMerchant ? 'Orders' : 'History'}
            </Button>
          }
        />

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>Order status flow:</span>
          <StatusBadge tone="info" dot>
            Processing
          </StatusBadge>
          <span aria-hidden="true">→</span>
          <StatusBadge tone="warning" dot>
            Shipped
          </StatusBadge>
          <span aria-hidden="true">→</span>
          <StatusBadge tone="success" dot>
            Delivered
          </StatusBadge>
          <span aria-hidden="true">→</span>
          <StatusBadge tone="danger" dot>
            Cancelled
          </StatusBadge>
        </div>

        <div className="space-y-4">
          <div className="-mx-1 flex items-center gap-1 overflow-x-auto px-1 pb-1">
            {TABS.map((tab) => (
              <Button
                key={tab}
                type="button"
                variant={activeTab === tab ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => {
                  if (tab === 'All') {
                    setActiveTab(tab);
                  } else {
                    toast.info('Filtering by status is not yet available.');
                  }
                }}
                className={cn(
                  'shrink-0 whitespace-nowrap rounded-lg',
                  activeTab === tab
                    ? 'bg-orange-50 font-semibold text-orange-700 hover:bg-orange-50'
                    : 'text-slate-600'
                )}
              >
                {tab} (
                {tab === 'All'
                  ? ordersMeta?.totalItems ?? orders.length
                  : orders.filter((order) => order.status === tab).length}
                )
              </Button>
            ))}
          </div>

          <DataTable<Order>
            data={filteredOrders}
            columns={orderColumns}
            getRowId={(order) => order.id}
            isLoading={isLoading}
            isError={isError}
            errorMessage={
              error instanceof Error ? error.message : undefined
            }
            onRetry={() => refetch()}
            selectedIds={isMerchant ? selectedRows : undefined}
            onSelectionChange={isMerchant ? setSelectedRows : undefined}
            bulkActions={
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleBulkAction('mark-shipped')}
                >
                  Mark as shipped
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleBulkAction('mark-delivered')}
                >
                  Mark as delivered
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleBulkAction('delete')}
                  className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                >
                  Delete
                </Button>
              </>
            }
            toolbar={
              <TableToolbar
                search={
                  <SearchInput
                    value={searchTerm}
                    onChange={setSearchTerm}
                    placeholder={
                      isMerchant
                        ? 'Search orders by ID or customer...'
                        : 'Search by ID or product...'
                    }
                    aria-label="Search orders"
                  />
                }
              />
            }
            empty={
              hasActiveSearch ? (
                <NoResultsEmpty
                  title="No orders match your search"
                  description="Try a different order ID, customer, or product."
                  onClear={() => setSearchTerm('')}
                />
              ) : (
                <NoOrdersEmpty
                  isMerchant={isMerchant}
                  onBrowse={
                    isMerchant
                      ? () => router.push('/dashboard/store/products')
                      : () => router.push('/marketplace')
                  }
                />
              )
            }
            pagination={
              ordersMeta && ordersMeta.totalItems > 0
                ? {
                    page: ordersMeta.currentPage ?? page,
                    pageSize: ORDERS_PER_PAGE,
                    total: ordersMeta.totalItems,
                    totalPages: ordersMeta.totalPages,
                    onPageChange: handlePageChange,
                    itemLabel: isMerchant ? 'orders' : 'purchases',
                  }
                : undefined
            }
            rowActions={(order) => (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`View order ${order.id}`}
                onClick={() => setSelectedOrder(order)}
                className="text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <MoreHorizontal aria-hidden="true" />
              </Button>
            )}
          />
        </div>
      </div>

      <Modal
        open={Boolean(selectedOrder)}
        onOpenChange={(open) => {
          if (!open) setSelectedOrder(null);
        }}
        title="Order details"
        description={
          selectedOrder ? `Full details for order #${selectedOrder.id}` : undefined
        }
        size="md"
        footer={
          selectedOrder ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSelectedOrder(null)}
                className="w-full sm:w-auto"
              >
                Close
              </Button>
              {isMerchant && (
                <Button
                  type="button"
                  onClick={() => {
                    router.push(
                      `/dashboard/messages?receiverId=${selectedOrder.userId}`
                    );
                    setSelectedOrder(null);
                  }}
                  className="w-full sm:w-auto"
                >
                  <MessageSquare aria-hidden="true" /> Message customer
                </Button>
              )}
            </>
          ) : undefined
        }
      >
        {selectedOrder && (
          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {isMerchant ? 'Customer' : 'Store'}
              </dt>
              <dd className="mt-1 text-sm font-medium text-slate-900">
                {selectedOrder.customerName}
              </dd>
              <dd className="mt-0.5 break-all text-xs text-slate-500">
                {selectedOrder.customerEmail}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Status
              </dt>
              <dd className="mt-1.5">
                <StatusBadge tone={orderTone(selectedOrder.status)} dot>
                  {selectedOrder.status}
                </StatusBadge>
              </dd>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Product
              </dt>
              <dd className="mt-1 text-sm font-medium text-slate-900">
                {selectedOrder.productName}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Items
              </dt>
              <dd className="mt-1 text-sm font-medium text-slate-900">
                {selectedOrder.itemCount}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Total
              </dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">
                £{selectedOrder.total.toFixed(2)}
              </dd>
              {selectedOrder.rewardDiscount > 0 && (
                <dd className="mt-0.5 text-xs text-emerald-600">
                  −£{selectedOrder.rewardDiscount.toFixed(2)} MCOM Rewards
                  discount
                </dd>
              )}
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Date
              </dt>
              <dd className="mt-1 text-sm font-medium text-slate-900">
                {formatDate(selectedOrder.date).main}
              </dd>
            </div>
          </dl>
        )}
      </Modal>
    </>
  );
}
