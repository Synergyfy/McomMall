'use client';

import * as React from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  ChevronRight,
  PlusCircle,
  MoreHorizontal,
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Service } from '@/service/services/types';
import PromotionalCatalogPanel from '@/components/promotional/PromotionalCatalogPanel';
import {
  getPricingTypeLabel,
  getServicePriceLabel,
} from '@/lib/service-pricing';
import { useCapability } from '@/components/capability/CapabilityProvider';
import { UsageMeter } from '@/components/capability/UsageMeter';
import { QuotaLockedBadge } from '@/components/capability/QuotaLockedBadge';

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
  const { data: services = [], isLoading, isError, error } = useGetMyServices();
  const [selectedRows, setSelectedRows] = React.useState<string[]>([]);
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

  const handleSelectAll = (checked: boolean) => {
    setSelectedRows(checked ? services.map((s) => s.id) : []);
  };

  const handleSelectRow = (serviceId: string, checked: boolean) => {
    setSelectedRows((prev) =>
      checked ? [...prev, serviceId] : prev.filter((id) => id !== serviceId),
    );
  };

  const isAllSelected =
    selectedRows.length > 0 &&
    services &&
    selectedRows.length === services.length;

  return (
    <>
      <div className="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8 font-sans">
        <AlertDialog
          open={showDeleteConfirmation}
          onOpenChange={setShowDeleteConfirmation}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Are you sure?</AlertDialogTitle>
              <AlertDialogDescription>
                This action cannot be undone. This will permanently delete the
                service.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleDelete} disabled={isDeleting}>
                {isDeleting ? 'Deleting...' : 'Delete'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <div className="max-w-7xl mx-auto">
          <header className="flex flex-col sm:flex-row justify-between sm:items-center mb-6 gap-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-800">
                Services Dashboard
              </h1>
              <p className="text-sm text-gray-600 mt-2">
                Manage your services, view their status, and perform actions like
                editing or deleting them.
              </p>
              <div className="mt-3">
                <UsageMeter resource="services" />
              </div>
            </div>
            <div className="flex items-center text-sm text-gray-500">
              <span>Home</span>
              <ChevronRight className="h-4 w-4 mx-1" />
              <span className="text-gray-700">Dashboard</span>
            </div>
          </header>

          <div className="bg-white rounded-lg shadow-sm p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b pb-4 mb-4">
              <div className="flex flex-wrap items-center text-sm text-gray-600 -mb-2">
                <button
                  type="button"
                  onClick={() => setActiveView('mine')}
                  className={`px-3 py-2 rounded-md mb-2 ${activeView === 'mine'
                    ? 'bg-gray-100 font-semibold text-gray-800'
                    : ''
                    }`}
                >
                  My Services ({services.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('promotional')}
                  className={`px-3 py-2 rounded-md mb-2 ${activeView === 'promotional'
                    ? 'bg-sky-50 font-semibold text-sky-700'
                    : ''
                    }`}
                >
                  MCOM Promotional Services
                </button>
              </div>
              <Button
                className="mt-4 sm:mt-0 w-full sm:w-auto bg-red-600 hover:bg-red-700 text-white disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={!capability.canCreate}
                onClick={() => router.push('/dashboard/services/add-service')}
              >
                <PlusCircle className="mr-2 h-4 w-4" /> Add new service
              </Button>
            </div>

            {activeView === 'promotional' ? (
              <PromotionalCatalogPanel offeringType="service" />
            ) : (
              <>
            <div className="rounded-md border overflow-x-auto">
              <Table className="min-w-full">
                <TableHeader className="hidden md:table-header-group bg-gray-50">
                  <TableRow>
                    <TableHead className="w-[50px]">
                      <Checkbox
                        onCheckedChange={handleSelectAll}
                        checked={isAllSelected}
                        aria-label="Select all rows"
                      />
                    </TableHead>
                    <TableHead className="w-[80px]">Image</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Pricing Model</TableHead>
                    <TableHead>Price</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="w-[50px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="block md:table-row-group">
                  {isLoading ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-24 text-center">
                        Loading services...
                      </TableCell>
                    </TableRow>
                  ) : isError ? (
                    <TableRow>
                      <TableCell
                        colSpan={8}
                        className="h-24 text-center text-red-500"
                      >
                        Error loading services: {error.message}
                      </TableCell>
                    </TableRow>
                  ) : services.length > 0 ? (
                    services.map((service) => {
                      const firstImageUrl =
                        service.media && service.media.length > 0
                          ? service.media.find(isImageUrl) || service.media[0]
                          : service.images && service.images.length > 0
                            ? service.images.find(isImageUrl) ||
                              service.images[0]
                            : null;
                      return (
                        <TableRow
                          key={service.id}
                          className={`mobile-table-card md:table-row ${
                            service.quotaLocked ? 'opacity-50 grayscale' : ''
                          }`}
                          data-state={
                            selectedRows.includes(service.id) ? 'selected' : ''
                          }
                        >
                          <TableCell className="mobile-table-cell-checkbox md:table-cell">
                            <Checkbox
                              checked={selectedRows.includes(service.id)}
                              onCheckedChange={(checked) =>
                                handleSelectRow(service.id, !!checked)
                              }
                              aria-label={`Select row for ${service.name}`}
                            />
                          </TableCell>
                          <TableCell
                            data-label="Image"
                            className="mobile-table-cell md:table-cell"
                          >
                            <Link href={`/services/${service.id}`} passHref>
                              <div className="w-10 h-10 bg-gray-200 rounded-md flex items-center justify-center cursor-pointer overflow-hidden border border-gray-100">
                                {firstImageUrl ? (
                                  <img
                                    src={firstImageUrl}
                                    alt={service.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-8 h-8 text-gray-400 bg-gray-100 rounded flex items-center justify-center">
                                    <MoreHorizontal className="w-4 h-4 opacity-20" />
                                  </div>
                                )}
                              </div>
                            </Link>
                          </TableCell>
                          <TableCell
                            data-label="Name"
                            className="mobile-table-cell md:table-cell font-medium text-gray-800"
                          >
                            <Link
                              href={`/services/${service.id}`}
                              className="hover:underline"
                            >
                              {service.name}
                              {service.quotaLocked ? (
                                <span className="ml-2 inline-flex align-middle">
                                  <QuotaLockedBadge />
                                </span>
                              ) : null}
                            </Link>
                          </TableCell>
                          <TableCell
                            data-label="Status"
                            className="mobile-table-cell md:table-cell"
                          >
                            <Badge
                              variant={
                                service.adminDisabled
                                  ? 'destructive'
                                  : service.approvalStatus === 'pending'
                                    ? 'secondary'
                                    : service.approvalStatus === 'rejected'
                                      ? 'destructive'
                                      : service.status === 'draft'
                                        ? 'outline'
                                        : service.isActive
                                          ? 'default'
                                          : 'secondary'
                              }
                              className={
                                service.adminDisabled
                                  ? 'bg-amber-100 text-amber-800 border-none px-3'
                                  : service.approvalStatus === 'pending'
                                    ? 'bg-amber-100 text-amber-800 border-none px-3'
                                    : service.approvalStatus === 'rejected'
                                      ? 'bg-red-100 text-red-800 border-none px-3'
                                      : service.status === 'draft'
                                        ? 'bg-blue-50 text-blue-700 border-blue-100 px-3'
                                        : service.isActive
                                          ? 'bg-green-100 text-green-800 border-none px-3'
                                          : 'px-3'
                              }
                            >
                              {service.adminDisabled
                                ? 'Delisted by admin'
                                : service.approvalStatus === 'pending'
                                  ? 'Pending approval'
                                  : service.approvalStatus === 'rejected'
                                    ? 'Rejected'
                                    : service.status === 'draft'
                                      ? 'Draft'
                                      : service.isActive
                                        ? 'Active'
                                        : 'Inactive'}
                            </Badge>
                          </TableCell>
                          <TableCell
                            data-label="Pricing Model"
                            className="mobile-table-cell md:table-cell text-gray-600 capitalize"
                          >
                            {getPricingTypeLabel(service)}
                          </TableCell>
                          <TableCell
                            data-label="Price"
                            className="mobile-table-cell md:table-cell text-gray-900 font-bold"
                          >
                            {getServicePriceLabel(service)}
                          </TableCell>
                          <TableCell
                            data-label="Date"
                            className="mobile-table-cell md:table-cell text-gray-600"
                          >
                            <div className="flex flex-col text-xs items-end md:items-start">
                              <span className="font-medium text-gray-900">
                                {formatDate(
                                  service.created_at ||
                                    (service as any).createdAt ||
                                    '',
                                )}
                              </span>
                              <span className="text-gray-400 text-[10px] uppercase tracking-tighter">
                                Created
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="mobile-table-cell md:table-cell">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onSelect={() =>
                                    router.push(
                                      `/dashboard/services/edit/${service.id}`,
                                    )
                                  }
                                >
                                  <Edit className="mr-2 h-4 w-4" />
                                  Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onSelect={() => handleDuplicate(service)}
                                >
                                  <Copy className="mr-2 h-4 w-4" />
                                  Duplicate
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onSelect={() => handleToggleActive(service)}
                                >
                                  {service.isActive ? (
                                    <>
                                      <Pause className="mr-2 h-4 w-4" />
                                      Pause
                                    </>
                                  ) : (
                                    <>
                                      <Play className="mr-2 h-4 w-4" />
                                      Activate
                                    </>
                                  )}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onSelect={() => {
                                    setPromoteService(service);
                                    setShowPromoteModal(true);
                                  }}
                                  className="text-orange-600"
                                >
                                  <Megaphone className="mr-2 h-4 w-4" />
                                  Promote
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onSelect={() => {
                                    setSpareCapacityService(service);
                                    setShowSpareCapacityModal(true);
                                  }}
                                  className="text-teal-600"
                                >
                                  <Zap className="mr-2 h-4 w-4" />
                                  Spare Capacity
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onSelect={() => {
                                    setSelectedService(service.id);
                                    setShowDeleteConfirmation(true);
                                  }}
                                  className="text-red-600"
                                >
                                  <Trash2 className="mr-2 h-4 w-4" />
                                  Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableRow className="block md:table-row">
                      <TableCell
                        colSpan={8}
                        className="h-24 text-center block md:table-cell"
                      >
                        No services found.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
              </>
            )}
          </div>
        </div>
      </div>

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
