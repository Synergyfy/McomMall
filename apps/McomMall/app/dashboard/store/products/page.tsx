// app/page.tsx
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
import { SelectField } from '@/components/ui/select-field';
import { StatusBadge } from '@/components/ui/status-badge';
import { ConfirmDialog } from '@/components/ui/modal';
import {
  NoProductsEmpty,
  NoResultsEmpty,
} from '@/components/dashboard/empty-states';
import {
  ChevronRight,
  PlusCircle,
  Trash2,
  Edit,
  Eye,
  Copy,
  Megaphone,
  Archive,
  X,
} from 'lucide-react';
import { useGetMyProducts, useDeleteProduct, useAddProduct, useUpdateProduct } from '@/service/store/products/hook';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { PromoteProductModal } from './components/PromoteProductModal';
import { Product } from '@/service/listings/types';
import PromotionalCatalogPanel from '@/components/promotional/PromotionalCatalogPanel';
import { cn, getProductMainImage } from '@/lib/utils';
import { useCapability } from '@/components/capability/CapabilityProvider';
import { UsageMeter } from '@/components/capability/UsageMeter';
import { CapabilityLockedNotice } from '@/components/capability/CapabilityLockedNotice';
import { QuotaLockedBadge } from '@/components/capability/QuotaLockedBadge';

// --- HELPER COMPONENTS & TYPES ---
type ProductStatus = 'All' | 'Online' | 'Draft' | 'Pending Review' | 'In stock';

const PlaceholderImage = ({ className }: { className?: string }) => (
  <svg
    className={className}
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 100 100"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
  >
    <path d="M20 20 L80 80 M80 20 L20 80" />
  </svg>
);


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

// --- MAIN DASHBOARD COMPONENT ---
export default function StoreDashboard() {
  // --- STATE MANAGEMENT ---
  const capability = useCapability('products');
  const { data: products = [], isLoading, isError, error, refetch } = useGetMyProducts();
  const [activeTab, setActiveTab] = React.useState<string>('All');
  const [searchTerm, setSearchTerm] = React.useState('');
  const [selectedCategory, setSelectedCategory] = React.useState('all');
  const [selectedBrand, setSelectedBrand] = React.useState('all');
  const [selectedRows, setSelectedRows] = React.useState<string[]>([]);
  const [showDeleteConfirmation, setShowDeleteConfirmation] =
    React.useState(false);
  const [selectedProduct, setSelectedProduct] = React.useState<string | null>(
    null
  );
  const [promoteProduct, setPromoteProduct] = React.useState<Product | null>(null);
  const [showPromoteModal, setShowPromoteModal] = React.useState(false);

  const router = useRouter();
  const { mutate: deleteProduct, isPending: isDeleting } = useDeleteProduct();
  const { mutateAsync: addProduct } = useAddProduct();
  const { mutateAsync: updateProduct } = useUpdateProduct();

  const handleDelete = () => {
    if (selectedProduct) {
      deleteProduct(selectedProduct, {
        onSuccess: () => {
          setShowDeleteConfirmation(false);
          setSelectedProduct(null);
        },
      });
    }
  };

  const handleDuplicate = async (product: Product) => {
    try {
      const { id, createdAt, updatedAt, ...rest } = product as any;
      await addProduct({
        ...rest,
        title: `${product.title} (Copy)`,
        sku: `${product.sku || 'SKU'}-COPY-${Date.now()}`,
        productStatus: 'draft',
        businessId: product.business?.id || '',
      });
      const { toast } = await import('sonner');
      toast.success('Product duplicated as draft!');
    } catch (e: any) {
      const { toast } = await import('sonner');
      toast.error(e.message || 'Failed to duplicate product.');
    }
  };

  const handleArchive = async (productId: string) => {
    try {
      await updateProduct({ id: productId, productStatus: 'archived' } as any);
      const { toast } = await import('sonner');
      toast.success('Product archived.');
    } catch {
      const { toast } = await import('sonner');
      toast.error('Failed to archive product.');
    }
  };

  // --- FILTERING LOGIC ---
  const matchesTab = React.useCallback((product: Product, tab: string) => {
    if (tab === 'All') return true;
    if (tab === 'published')
      return (
        product.approvalStatus === 'approved' &&
        product.productStatus === 'published' &&
        !product.adminDisabled
      );
    if (tab === 'draft')
      return (
        product.approvalStatus !== 'pending' &&
        product.productStatus === 'draft' &&
        !product.adminDisabled
      );
    if (tab === 'pending')
      return (
        product.approvalStatus === 'pending' ||
        product.productStatus === 'pending' ||
        product.productStatus === 'Pending Review'
      );
    if (tab === 'in_stock')
      return Number(product.stock) > 0 && !product.adminDisabled;
    if (tab === 'disabled') return Boolean(product.adminDisabled);
    return product.productStatus === tab;
  }, []);

  const filteredProducts = React.useMemo(() => {
    if (!products) return [];
    let tempProducts = [...products];

    // 1. Filter by active tab
    if (activeTab !== 'All') {
      tempProducts = tempProducts.filter(p => matchesTab(p, activeTab));
    }

    // 2. Filter by search term (name or SKU)
    if (searchTerm) {
      tempProducts = tempProducts.filter(
        p =>
          p.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (p.sku && p.sku.toLowerCase().includes(searchTerm.toLowerCase()))
      );
    }

    // 3. Filter by category
    if (selectedCategory !== 'all') {
      tempProducts = tempProducts.filter(p => p.category === selectedCategory);
    }

    // 4. Filter by brand
    if (selectedBrand !== 'all') {
      tempProducts = tempProducts.filter(p => p.brand === selectedBrand);
    }

    return tempProducts;
  }, [products, activeTab, searchTerm, selectedCategory, selectedBrand, matchesTab]);

  // --- EVENT HANDLERS ---
  const handleResetFilters = () => {
    setActiveTab('All');
    setSearchTerm('');
    setSelectedCategory('all');
    setSelectedBrand('all');
  };

  const handleBulkAction = async (action: string) => {
    const { toast } = await import('sonner');
    if (selectedRows.length === 0) {
      toast.error('Please select products to perform a bulk action.');
      return;
    }

    try {
      if (action === 'delete') {
        await Promise.all(selectedRows.map(productId => deleteProduct(productId)));
        toast.success(`Deleted ${selectedRows.length} product${selectedRows.length === 1 ? '' : 's'}.`);
      } else if (action === 'publish' || action === 'unpublish') {
        const productStatus = action === 'publish' ? 'published' : 'draft';
        await Promise.all(
          selectedRows.map(id => updateProduct({ id, productStatus } as any))
        );
        toast.success(
          `${action === 'publish' ? 'Published' : 'Moved to draft'} ${selectedRows.length} product${selectedRows.length === 1 ? '' : 's'}.`
        );
      } else {
        toast.error('Unknown bulk action.');
        return;
      }
      setSelectedRows([]);
    } catch (e: any) {
      toast.error(e?.message || 'Bulk action failed.');
    }
  };

  // --- DERIVED STATE & CONSTANTS ---
  const TABS: { key: string; label: string }[] = [
    { key: 'All', label: 'All' },
    { key: 'published', label: 'Online' },
    { key: 'draft', label: 'Draft' },
    { key: 'pending', label: 'Pending Review' },
    { key: 'in_stock', label: 'In stock' },
    { key: 'disabled', label: 'Disabled' },
    { key: 'promotional', label: 'MCOM Promotions' },
  ];
  const categories = [...new Set((products || []).map(p => p.category))].filter((cat): cat is string => Boolean(cat));
  const brands = [...new Set((products || []).map(p => p.brand))].filter((brand): brand is string => Boolean(brand));
  const hasActiveFilters =
    activeTab !== 'All' ||
    Boolean(searchTerm) ||
    selectedCategory !== 'all' ||
    selectedBrand !== 'all';

  const getProductStatus = (product: Product) => {
    if (product.adminDisabled) {
      return { label: 'Delisted by admin', tone: 'warning' as const };
    }
    if (product.approvalStatus === 'pending') {
      return { label: 'Pending approval', tone: 'warning' as const };
    }
    if (product.approvalStatus === 'rejected') {
      return { label: 'Rejected', tone: 'danger' as const };
    }
    if (product.productStatus === 'published') {
      return { label: 'Online', tone: 'success' as const };
    }
    if (
      product.productStatus === 'pending' ||
      product.productStatus === 'Pending Review'
    ) {
      return { label: 'Pending Review', tone: 'warning' as const };
    }
    if (product.productStatus === 'draft') {
      return { label: 'Draft', tone: 'neutral' as const };
    }
    if (product.productStatus === 'archived') {
      return { label: 'Archived', tone: 'neutral' as const };
    }
    return { label: product.productStatus || 'Unknown', tone: 'neutral' as const };
  };

  const renderPrice = (product: Product) => {
    if (product.variations && product.variations.length > 0) {
      const prices = product.variations
        .map((variation: any) =>
          variation.salePrice && variation.salePrice < variation.price
            ? variation.salePrice
            : variation.price
        )
        .filter((price: number) => price > 0);
      if (prices.length === 0) {
        return (
          <span className="font-medium text-slate-900">
            £{(product.salePrice || product.price || 0).toFixed(2)}
          </span>
        );
      }
      const min = Math.min(...prices);
      const max = Math.max(...prices);
      return (
        <span className="font-semibold text-orange-600">
          {min === max
            ? `£${min.toFixed(2)}`
            : `£${min.toFixed(2)} - £${max.toFixed(2)}`}
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1.5 tabular-nums">
        {product.price !== product.salePrice && product.salePrice ? (
          <span className="text-xs text-slate-400 line-through">
            £{product.price.toFixed(2)}
          </span>
        ) : null}
        <span className="font-medium text-slate-900">
          £{(product.salePrice || product.price || 0).toFixed(2)}
        </span>
      </span>
    );
  };

  return (
    <>
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <PageHeader
          title="Store Dashboard"
          description="Manage your products, update availability, and promote your best sellers."
          breadcrumbs={
            <span className="inline-flex items-center gap-1">
              <span>Home</span>
              <ChevronRight className="size-3.5" aria-hidden="true" />
              <span className="text-slate-700">Dashboard</span>
            </span>
          }
          actions={
            <Button
              onClick={() =>
                router.push('/dashboard/store/products/add-product')
              }
              disabled={!capability.canCreate}
              className="w-full sm:w-auto"
            >
              <PlusCircle aria-hidden="true" /> Add new product
            </Button>
          }
        />

        <div>
          <UsageMeter resource="products" />
        </div>

        <div className="space-y-4">
          <div className="-mx-1 flex items-center gap-1 overflow-x-auto px-1 pb-1">
            {TABS.map((tab) => (
              <Button
                key={tab.key}
                type="button"
                variant={activeTab === tab.key ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => setActiveTab(tab.key)}
                className={cn(
                  'shrink-0 whitespace-nowrap rounded-lg',
                  activeTab === tab.key
                    ? 'bg-orange-50 font-semibold text-orange-700 hover:bg-orange-50'
                    : 'text-slate-600'
                )}
              >
                {tab.label}
                {tab.key === 'promotional'
                  ? ''
                  : ` (${
                      tab.key === 'All'
                        ? products?.length || 0
                        : products?.filter((p) => matchesTab(p, tab.key))
                            .length || 0
                    })`}
              </Button>
            ))}
          </div>

          {activeTab === 'promotional' ? (
            <PromotionalCatalogPanel offeringType="product" />
          ) : (
            <DataTable<Product>
              data={filteredProducts}
              isLoading={isLoading}
              loadingRows={6}
              isError={isError}
              errorMessage={
                error?.message
                  ? `Error loading products: ${error.message}`
                  : undefined
              }
              onRetry={() => refetch()}
              getRowId={(product) => product.id}
              rowClassName={(product) =>
                product.quotaLocked
                  ? 'opacity-60 grayscale'
                  : product.approvalStatus === 'pending' ||
                      product.approvalStatus === 'rejected' ||
                      product.productStatus === 'pending' ||
                      product.productStatus === 'Pending Review'
                    ? 'bg-amber-50/40 hover:bg-amber-50/60'
                    : ''
              }
              selectedIds={selectedRows}
              onSelectionChange={setSelectedRows}
              bulkActions={
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleBulkAction('publish')}
                  >
                    Publish
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleBulkAction('unpublish')}
                  >
                    Move to draft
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
                      placeholder="Search products by name or SKU..."
                      aria-label="Search products"
                    />
                  }
                  filters={
                    <>
                      <SelectField
                        options={[
                          { value: 'all', label: 'All categories' },
                          ...categories.map((category) => ({
                            value: category,
                            label: category,
                          })),
                        ]}
                        value={selectedCategory}
                        onValueChange={setSelectedCategory}
                        ariaLabel="Filter by category"
                        fullWidth={false}
                        className="w-[calc(50%-0.25rem)] sm:w-[170px]"
                      />
                      <SelectField
                        options={[
                          { value: 'all', label: 'All brands' },
                          ...brands.map((brand) => ({
                            value: brand,
                            label: brand,
                          })),
                        ]}
                        value={selectedBrand}
                        onValueChange={setSelectedBrand}
                        ariaLabel="Filter by brand"
                        fullWidth={false}
                        className="w-[calc(50%-0.25rem)] sm:w-[170px]"
                      />
                      {hasActiveFilters && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={handleResetFilters}
                          className="text-slate-500"
                        >
                          <X aria-hidden="true" /> Reset
                        </Button>
                      )}
                    </>
                  }
                />
              }
              empty={
                hasActiveFilters ? (
                  <NoResultsEmpty
                    title="No products match your filters"
                    description="Try a different search or clear your filters."
                    onClear={handleResetFilters}
                  />
                ) : (
                  <NoProductsEmpty
                    onCreate={() =>
                      router.push('/dashboard/store/products/add-product')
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
                  cell: (product) => {
                    const image = getProductMainImage(product);
                    return (
                      <Link
                        href={`/dashboard/product/${product.id}`}
                        className="block size-10 overflow-hidden rounded-lg border border-slate-100 bg-slate-100"
                      >
                        {image ? (
                          <img
                            src={image}
                            alt={product.title}
                            className="size-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <span className="flex size-full items-center justify-center">
                            <PlaceholderImage className="size-7 text-slate-400" />
                          </span>
                        )}
                      </Link>
                    );
                  },
                },
                {
                  id: 'name',
                  header: 'Product',
                  sortable: true,
                  sortValue: (product) => product.title,
                  mobile: { role: 'title' },
                  cell: (product) => (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/dashboard/product/${product.id}`}
                        className="font-medium text-slate-900 hover:text-orange-700 hover:underline"
                      >
                        {product.title}
                      </Link>
                      {product.quotaLocked ? <QuotaLockedBadge /> : null}
                    </div>
                  ),
                },
                {
                  id: 'status',
                  header: 'Status',
                  mobile: { role: 'badge' },
                  cell: (product) => {
                    const status = getProductStatus(product);
                    return (
                      <StatusBadge tone={status.tone} dot>
                        {status.label}
                      </StatusBadge>
                    );
                  },
                },
                {
                  id: 'sku',
                  header: 'SKU',
                  hideBelow: 'lg',
                  mobile: { role: 'meta', label: 'SKU' },
                  cell: (product) => (
                    <span className="font-mono text-xs text-slate-500">
                      {product.sku || '—'}
                    </span>
                  ),
                },
                {
                  id: 'stock',
                  header: 'Stock',
                  sortable: true,
                  sortValue: (product) => Number(product.stock) || 0,
                  mobile: { role: 'meta', label: 'Stock' },
                  cell: (product) =>
                    product.stock && product.stock > 0 ? (
                      <span className="font-medium text-emerald-600">
                        In stock{' '}
                        <span className="font-normal text-slate-500">
                          ({product.stock})
                        </span>
                      </span>
                    ) : (
                      <span className="font-medium text-red-600">
                        Out of stock{' '}
                        <span className="font-normal text-slate-500">
                          ({product.stock || 0})
                        </span>
                      </span>
                    ),
                },
                {
                  id: 'price',
                  header: 'Price',
                  align: 'right',
                  sortable: true,
                  sortValue: (product) =>
                    Number(product.salePrice || product.price) || 0,
                  mobile: { role: 'meta', label: 'Price' },
                  cell: (product) => renderPrice(product),
                },
                {
                  id: 'category',
                  header: 'Type',
                  hideBelow: 'lg',
                  mobile: { role: 'meta', label: 'Type' },
                  cell: (product) => product.category || '—',
                },
                {
                  id: 'views',
                  header: 'Views',
                  align: 'right',
                  hideBelow: 'xl',
                  mobile: { role: 'meta', label: 'Views' },
                  cell: (product) => (
                    <span className="tabular-nums">{product.views || 0}</span>
                  ),
                },
                {
                  id: 'updatedAt',
                  header: 'Last updated',
                  sortable: true,
                  sortValue: (product) =>
                    product.updatedAt || product.createdAt || '',
                  mobile: { role: 'meta', label: 'Updated' },
                  cell: (product) => (
                    <span className="whitespace-nowrap text-xs text-slate-500">
                      {formatDate(product.updatedAt || product.createdAt || '')}
                    </span>
                  ),
                },
              ]}
              rowActions={(product) => (
                <RowActionsMenu
                  label={`Actions for ${product.title}`}
                  items={[
                    {
                      label: 'View product',
                      icon: Eye,
                      onSelect: () =>
                        window.open(`/dashboard/product/${product.id}`, '_blank'),
                    },
                    {
                      label: 'Edit',
                      icon: Edit,
                      onSelect: () =>
                        router.push(`/dashboard/store/products/edit/${product.id}`),
                    },
                    {
                      label: 'Duplicate',
                      icon: Copy,
                      onSelect: () => handleDuplicate(product),
                    },
                    {
                      label: 'Promote',
                      icon: Megaphone,
                      variant: 'brand',
                      onSelect: () => {
                        setPromoteProduct(product);
                        setShowPromoteModal(true);
                      },
                    },
                    {
                      label: 'Archive',
                      icon: Archive,
                      separatorBefore: true,
                      onSelect: () => handleArchive(product.id),
                    },
                    {
                      label: 'Delete',
                      icon: Trash2,
                      variant: 'destructive',
                      separatorBefore: true,
                      onSelect: () => {
                        setSelectedProduct(product.id);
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
        title="Delete product?"
        description="This action cannot be undone. This will permanently delete the product."
        confirmLabel="Delete"
        variant="destructive"
        loading={isDeleting}
        onConfirm={handleDelete}
      />

      {/* Promote Modal */}
      <PromoteProductModal
        product={promoteProduct}
        open={showPromoteModal}
        onClose={() => {
          setShowPromoteModal(false);
          setPromoteProduct(null);
        }}
      />
    </>
  );
}
