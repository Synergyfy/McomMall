'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import {
  DataTable,
  RowActionsMenu,
  TableToolbar,
} from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/page-header';
import { SearchInput } from '@/components/ui/search-input';
import { StatusBadge } from '@/components/ui/status-badge';
import { ConfirmDialog } from '@/components/ui/modal';
import {
  NoResultsEmpty,
  NoServicesEmpty,
} from '@/components/dashboard/empty-states';
import {
  ChevronRight,
  PlusCircle,
  Trash2,
  Edit,
  Copy,
  Megaphone,
  Zap,
  Pause,
  Play,
} from 'lucide-react';
import {
  useGetMyServices,
  useDeleteService,
  useAddService,
  useUpdateService,
} from '@/service/services/hook';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { SpareCapacityModal } from './components/SpareCapacityModal';
import { PromoteServiceModal } from './components/PromoteServiceModal';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Service } from '@/service/services/types';
import PromotionalCatalogPanel from '@/components/promotional/PromotionalCatalogPanel';
import {
  getPricingTypeLabel,
  getServicePriceLabel,
} from '@/lib/service-pricing';
import { useCapability } from '@/components/capability/CapabilityProvider';
import { UsageMeter } from '@/components/capability/UsageMeter';
import { QuotaLockedBadge } from '@/components/capability/QuotaLockedBadge';
import { cn } from '@/lib/utils';

const isImageUrl = (url: string) => {
  if (!url) return false;
  // More permissive: check for common image extensions OR protocol indicating an external image
  // Some CDN URLs might not have clean extensions
  return (
    /\.(jpeg|jpg|gif|png|webp|svg|bmp)$/i.test(url) ||
    url.startsWith('http') ||
    url.startsWith('data:image')
  );
};

const formatDate = (dateString: string) => {
  if (!dateString) return 'N/A';
  const date = new Date(dateString);
  if (isNaN(date.getTime())) {
    return 'Invalid Date';
  }
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
};

export default function ServicesDashboard() {
  const capability = useCapability('services');
  const { data: services = [], isLoading, isError, error, refetch } = useGetMyServices();
  const [showDeleteConfirmation, setShowDeleteConfirmation] =
    React.useState(false);
  const [selectedService, setSelectedService] = React.useState<string | null>(
    null,
  );
  const [promoteService, setPromoteService] = React.useState<Service | null>(
    null,
  );
  const [showPromoteModal, setShowPromoteModal] = React.useState(false);
  const [spareCapacityService, setSpareCapacityService] =
    React.useState<Service | null>(null);
  const [showSpareCapacityModal, setShowSpareCapacityModal] =
    React.useState(false);
  const [activeView, setActiveView] = React.useState<'mine' | 'promotional'>(
    'mine',
  );

  const queryClient = useQueryClient();
  const router = useRouter();
  const { mutate: deleteService, isPending: isDeleting } = useDeleteService();
  const { mutateAsync: addService } = useAddService();
  const { mutateAsync: updateService } = useUpdateService();

  const handleDuplicate = async (service: Service) => {
    try {
      const { id, created_at, updated_at, deletedAt, business, ...rest } =
        service as any;
      await addService({
        ...rest,
        name: `${service.name} (Copy)`,
        isActive: false,
        businessId: service.businessId,
      });
      queryClient.invalidateQueries({ queryKey: ['my-services'] });
      toast.success('Service duplicated as inactive copy!');
    } catch (e: any) {
      toast.error(
        e.response?.data?.message ||
          e.message ||
          'Failed to duplicate service.',
      );
    }
  };

  const handleToggleActive = async (service: Service) => {
    try {
      const nextActive = !service.isActive;
      await updateService({
        id: service.id,
        isActive: nextActive,
        ...(nextActive && service.status === 'draft'
          ? { status: 'published' as const }
          : {}),
      } as any);
      toast.success(`Service ${nextActive ? 'activated' : 'paused'}!`);
    } catch (e: any) {
      toast.error(
        e.response?.data?.message || e.message || 'Failed to update service.',
      );
    }
  };

  const handleDelete = () => {
    if (selectedService) {
      deleteService(selectedService, {
        onSuccess: () => {
          setShowDeleteConfirmation(false);
          setSelectedService(null);
        },
      });
    }
  };

  const [searchTerm, setSearchTerm] = React.useState('');

  const filteredServices = React.useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return services;
    return services.filter(
      (service) =>
        service.name?.toLowerCase().includes(query) ||
        getPricingTypeLabel(service).toLowerCase().includes(query)
    );
  }, [services, searchTerm]);

  const getServiceStatus = (service: Service) => {
    if (service.adminDisabled) {
      return { label: 'Delisted by admin', tone: 'warning' as const };
    }
    if (service.approvalStatus === 'pending') {
      return { label: 'Pending approval', tone: 'warning' as const };
    }
    if (service.approvalStatus === 'rejected') {
      return { label: 'Rejected', tone: 'danger' as const };
    }
    if (service.status === 'draft') {
      return { label: 'Draft', tone: 'info' as const };
    }
    if (service.isActive) {
      return { label: 'Active', tone: 'success' as const };
    }
    return { label: 'Inactive', tone: 'neutral' as const };
  };

  return (
    <>
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <PageHeader
          title="Services Dashboard"
          description="Manage your services, view their status, and keep your availability up to date."
          breadcrumbs={
            <span className="inline-flex items-center gap-1">
              <span>Home</span>
              <ChevronRight className="size-3.5" aria-hidden="true" />
              <span className="text-slate-700">Dashboard</span>
            </span>
          }
          actions={
            <Button
              onClick={() => router.push('/dashboard/services/add-service')}
              disabled={!capability.canCreate}
              className="w-full sm:w-auto"
            >
              <PlusCircle aria-hidden="true" /> Add new service
            </Button>
          }
        />

        <div>
          <UsageMeter resource="services" />
        </div>

        <div className="space-y-4">
          <div className="-mx-1 flex items-center gap-1 overflow-x-auto px-1 pb-1">
            <Button
              type="button"
              variant={activeView === 'mine' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setActiveView('mine')}
              className={cn(
                'shrink-0 whitespace-nowrap rounded-lg',
                activeView === 'mine'
                  ? 'bg-orange-50 font-semibold text-orange-700 hover:bg-orange-50'
                  : 'text-slate-600'
              )}
            >
              My Services ({services.length})
            </Button>
            <Button
              type="button"
              variant={activeView === 'promotional' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setActiveView('promotional')}
              className={cn(
                'shrink-0 whitespace-nowrap rounded-lg',
                activeView === 'promotional'
                  ? 'bg-orange-50 font-semibold text-orange-700 hover:bg-orange-50'
                  : 'text-slate-600'
              )}
            >
              MCOM Promotional Services
            </Button>
          </div>

          {activeView === 'promotional' ? (
            <PromotionalCatalogPanel offeringType="service" />
          ) : (
            <DataTable<Service>
              data={filteredServices}
              isLoading={isLoading}
              loadingRows={6}
              isError={isError}
              errorMessage={
                error?.message
                  ? `Error loading services: ${error.message}`
                  : undefined
              }
              onRetry={() => refetch()}
              getRowId={(service) => service.id}
              rowClassName={(service) =>
                service.quotaLocked ? 'opacity-60 grayscale' : ''
              }
              toolbar={
                <TableToolbar
                  search={
                    <SearchInput
                      value={searchTerm}
                      onChange={setSearchTerm}
                      placeholder="Search services..."
                      aria-label="Search services"
                    />
                  }
                />
              }
              empty={
                searchTerm.trim() ? (
                  <NoResultsEmpty
                    title="No services match your search"
                    description="Try a different search term or clear the search."
                    onClear={() => setSearchTerm('')}
                  />
                ) : (
                  <NoServicesEmpty
                    onCreate={() =>
                      router.push('/dashboard/services/add-service')
                    }
                    showAction={capability.canCreate}
                  />
                )
              }
              columns={[
                {
                  id: 'image',
                  header: 'Image',
                  width: '68px',
                  mobile: { role: 'hidden' },
                  cell: (service) => {
                    const image =
                      service.media && service.media.length > 0
                        ? service.media.find(isImageUrl) || service.media[0]
                        : service.images && service.images.length > 0
                          ? service.images.find(isImageUrl) || service.images[0]
                          : null;
                    return (
                      <Link
                        href={`/services/${service.id}`}
                        className="block size-10 overflow-hidden rounded-lg border border-slate-100 bg-slate-100"
                      >
                        {image ? (
                          <img
                            src={image}
                            alt={service.name}
                            className="size-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <span className="flex size-full items-center justify-center text-slate-400">
                            <Zap className="size-4 opacity-40" aria-hidden="true" />
                          </span>
                        )}
                      </Link>
                    );
                  },
                },
                {
                  id: 'name',
                  header: 'Service',
                  sortable: true,
                  sortValue: (service) => service.name,
                  mobile: { role: 'title' },
                  cell: (service) => (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/services/${service.id}`}
                        className="font-medium text-slate-900 hover:text-orange-700 hover:underline"
                      >
                        {service.name}
                      </Link>
                      {service.quotaLocked ? <QuotaLockedBadge /> : null}
                    </div>
                  ),
                },
                {
                  id: 'status',
                  header: 'Status',
                  mobile: { role: 'badge' },
                  cell: (service) => {
                    const status = getServiceStatus(service);
                    return (
                      <StatusBadge tone={status.tone} dot>
                        {status.label}
                      </StatusBadge>
                    );
                  },
                },
                {
                  id: 'pricingModel',
                  header: 'Pricing model',
                  mobile: { role: 'meta', label: 'Pricing' },
                  cell: (service) => (
                    <span className="capitalize text-slate-600">
                      {getPricingTypeLabel(service)}
                    </span>
                  ),
                },
                {
                  id: 'price',
                  header: 'Price',
                  align: 'right',
                  mobile: { role: 'meta', label: 'Price' },
                  cell: (service) => (
                    <span className="font-semibold text-slate-900">
                      {getServicePriceLabel(service)}
                    </span>
                  ),
                },
                {
                  id: 'createdAt',
                  header: 'Created',
                  sortable: true,
                  sortValue: (service) =>
                    service.created_at || (service as any).createdAt || '',
                  mobile: { role: 'meta', label: 'Created' },
                  cell: (service) => (
                    <span className="whitespace-nowrap text-xs text-slate-500">
                      {formatDate(
                        service.created_at || (service as any).createdAt || ''
                      )}
                    </span>
                  ),
                },
              ]}
              rowActions={(service) => (
                <RowActionsMenu
                  label={`Actions for ${service.name}`}
                  items={[
                    {
                      label: 'Edit',
                      icon: Edit,
                      onSelect: () =>
                        router.push(`/dashboard/services/edit/${service.id}`),
                    },
                    {
                      label: 'Duplicate',
                      icon: Copy,
                      onSelect: () => handleDuplicate(service),
                    },
                    service.isActive
                      ? {
                          label: 'Pause',
                          icon: Pause,
                          onSelect: () => handleToggleActive(service),
                        }
                      : {
                          label: 'Activate',
                          icon: Play,
                          onSelect: () => handleToggleActive(service),
                        },
                    {
                      label: 'Promote',
                      icon: Megaphone,
                      variant: 'brand',
                      onSelect: () => {
                        setPromoteService(service);
                        setShowPromoteModal(true);
                      },
                    },
                    {
                      label: 'Spare Capacity',
                      icon: Zap,
                      onSelect: () => {
                        setSpareCapacityService(service);
                        setShowSpareCapacityModal(true);
                      },
                    },
                    {
                      label: 'Delete',
                      icon: Trash2,
                      variant: 'destructive',
                      separatorBefore: true,
                      onSelect: () => {
                        setSelectedService(service.id);
                        setShowDeleteConfirmation(true);
                      },
                    },
                  ]}
                />
              )}
            />
          )}
        </div>
      </div>

      <ConfirmDialog
        open={showDeleteConfirmation}
        onOpenChange={setShowDeleteConfirmation}
        title="Delete service?"
        description="This action cannot be undone. This will permanently delete the service."
        confirmLabel="Delete"
        variant="destructive"
        loading={isDeleting}
        onConfirm={handleDelete}
      />

      {/* Spare Capacity Modal */}
      <SpareCapacityModal
        service={spareCapacityService}
        open={showSpareCapacityModal}
        onClose={() => {
          setShowSpareCapacityModal(false);
          setSpareCapacityService(null);
        }}
      />

      {/* Promote Service Modal */}
      <PromoteServiceModal
        service={promoteService}
        open={showPromoteModal}
        onClose={() => {
          setShowPromoteModal(false);
          setPromoteService(null);
        }}
      />
    </>
  );
}
