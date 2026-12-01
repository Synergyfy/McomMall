// app/page.tsx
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import {
  ChevronRight,
  PlusCircle,
  Search,
  MoreHorizontal,
  Trash2,
  Edit,
  Eye,
  Copy,
  Megaphone,
  Archive,
} from 'lucide-react';
import { useGetMyProducts, useDeleteProduct, useAddProduct, useUpdateProduct } from '@/service/store/products/hook';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { PromoteProductModal } from './components/PromoteProductModal';
import { Product } from '@/service/listings/types';
import PromotionalCatalogPanel from '@/components/promotional/PromotionalCatalogPanel';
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
import { getProductMainImage } from '@/lib/utils';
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
  const { data: products = [], isLoading, isError, error } = useGetMyProducts();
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

  const handleSelectAll = (checked: boolean) => {
    setSelectedRows(checked ? filteredProducts.map(p => p.id) : []);
  };

  const handleSelectRow = (productId: string, checked: boolean) => {
    setSelectedRows(prev =>
      checked ? [...prev, productId] : prev.filter(id => id !== productId)
    );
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
  const isAllSelected =
    selectedRows.length > 0 &&
    filteredProducts &&
    selectedRows.length === filteredProducts.length;

  return (
    <>
      {/* Custom CSS for mobile table view */}
      <style jsx global>{`
        @media (max-width: 767px) {
          .mobile-table-card {
            display: block;
            width: 100%;
            border-bottom: 1px solid #e5e7eb;
            padding: 1rem 0;
          }
          .mobile-table-card:last-child {
            border-bottom: none;
          }
          .mobile-table-cell {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 0.5rem 1rem;
            text-align: right;
          }
          .mobile-table-cell::before {
            content: attr(data-label);
            font-weight: 600;
            text-align: left;
            margin-right: 1rem;
          }
          .mobile-table-cell-checkbox {
            padding: 0.5rem 1rem;
          }
        }
      `}</style>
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
                product.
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
          {/* Header Section */}
          <header className="flex flex-col sm:flex-row justify-between sm:items-center mb-6 gap-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-800">
                Store Dashboard
              </h1>
              <div className="mt-3">
                <UsageMeter resource="products" />
              </div>
            </div>
            <div className="flex items-center text-sm text-gray-500">
              <span>Home</span>
              <ChevronRight className="h-4 w-4 mx-1" />
              <span className="text-gray-700">Dashboard</span>
            </div>
          </header>

          {/* Main Content Area */}
          <div className="bg-white rounded-lg shadow-sm p-4 sm:p-6">
            {/* Tabs and Add Product Button */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b pb-4 mb-4">
              <div className="flex flex-wrap items-center text-sm text-gray-600 -mb-2">
                {TABS.map(tab => (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key)}
                    className={`pb-2 sm:pb-0 px-3 py-2 rounded-md mb-2 ${activeTab === tab.key
                      ? 'bg-gray-100 font-semibold text-gray-800'
                      : ''
                      }`}
                  >
                    {tab.label}
                    {tab.key === 'promotional'
                      ? ''
                      : ` (${
                          tab.key === 'All'
                            ? products?.length || 0
                            : products?.filter(p => matchesTab(p, tab.key))
                                .length || 0
                        })`}
                  </button>
                ))}
              </div>
              <Button
                className="mt-4 sm:mt-0 w-full sm:w-auto bg-red-600 hover:bg-red-700 text-white disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={!capability.canCreate}
                onClick={() =>
                  router.push('/dashboard/store/products/add-product')
                }
              >
                <PlusCircle className="mr-2 h-4 w-4" /> Add new product
              </Button>
            </div>

            {activeTab === 'promotional' ? (
              <PromotionalCatalogPanel offeringType="product" />
            ) : (
              <>
            {/* Filters and Search Section */}
            <div className="flex flex-col md:flex-row gap-4 mb-4">
              <div className="flex flex-col sm:flex-row gap-4 flex-grow">
                <Select
                  value={selectedCategory}
                  onValueChange={setSelectedCategory}
                >
                  <SelectTrigger className="w-full sm:w-auto md:w-[180px]">
                    <SelectValue placeholder="Select a category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Categories</SelectItem>
                    {categories.map(cat => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={selectedBrand} onValueChange={setSelectedBrand}>
                  <SelectTrigger className="w-full sm:w-auto md:w-[180px]">
                    <SelectValue placeholder="Select a brand" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Brands</SelectItem>
                    {brands.map(brand => (
                      <SelectItem key={brand} value={brand}>
                        {brand}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="ghost"
                  onClick={handleResetFilters}
                  className="w-full sm:w-auto"
                >
                  Reset
                </Button>
              </div>
              <div className="flex gap-2">
                <Input
                  placeholder="Search Products..."
                  className="flex-grow"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                />
                <Button
                  className="bg-red-600 hover:bg-red-700 text-white"
                  aria-label="Search"
                >
                  <Search className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Bulk Actions */}
            <div className="flex items-center gap-4 mb-4">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="select-all-mobile"
                  onCheckedChange={handleSelectAll}
                  checked={isAllSelected}
                  aria-label="Select all rows"
                />
                <label
                  htmlFor="select-all-mobile"
                  className="text-sm font-medium"
                >
                  Select All
                </label>
              </div>
              <Select onValueChange={handleBulkAction}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Bulk Actions" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="delete">Delete Selected</SelectItem>
                  <SelectItem value="publish">Publish Selected</SelectItem>
                  <SelectItem value="unpublish">Unpublish Selected</SelectItem>
                </SelectContent>
              </Select>
              {/* The "Apply" button is removed in favor of direct action from the Select dropdown for simplicity */}
            </div>

            {/* Products Table */}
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
                    <TableHead>SKU</TableHead>
                    <TableHead>Stock</TableHead>
                    <TableHead>Price</TableHead>
                    <TableHead className="hidden lg:table-cell">Type</TableHead>
                    <TableHead className="hidden lg:table-cell">
                      Views
                    </TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="w-[50px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="block md:table-row-group">
                  {isLoading ? (
                    <TableRow>
                      <TableCell colSpan={11} className="h-24 text-center">
                        Loading products...
                      </TableCell>
                    </TableRow>
                  ) : isError ? (
                    <TableRow>
                      <TableCell
                        colSpan={11}
                        className="h-24 text-center text-red-500"
                      >
                        Error loading products: {error.message}
                      </TableCell>
                    </TableRow>
                  ) : filteredProducts.length > 0 ? (
                    filteredProducts.map(product => {
                      const firstImageUrl = getProductMainImage(product);
                      return (
                        <TableRow
                          key={product.id}
                          className={`mobile-table-card md:table-row ${
                            product.quotaLocked
                              ? 'opacity-50 grayscale'
                              : product.approvalStatus === 'pending' ||
                            product.approvalStatus === 'rejected' ||
                            product.productStatus === 'pending' ||
                            product.productStatus === 'Pending Review'
                              ? 'bg-red-50'
                              : ''
                          }`}
                          data-state={
                            selectedRows.includes(product.id) ? 'selected' : ''
                          }
                        >
                          <TableCell className="mobile-table-cell-checkbox md:table-cell">
                            <Checkbox
                              checked={selectedRows.includes(product.id)}
                              onCheckedChange={checked =>
                                handleSelectRow(product.id, !!checked)
                              }
                              aria-label={`Select row for ${product.title}`}
                            />
                          </TableCell>
                          <TableCell
                            data-label="Image"
                            className="mobile-table-cell md:table-cell"
                          >
                            <Link
                              href={`/dashboard/product/${product.id}`}
                              passHref
                            >
                              <div className="w-10 h-10 bg-gray-200 rounded-md flex items-center justify-center cursor-pointer">
                                {firstImageUrl ? (
                                  <img
                                    src={firstImageUrl}
                                    alt={product.title}
                                    className="w-full h-full object-cover rounded-md"
                                  />
                                ) : (
                                  <PlaceholderImage className="w-8 h-8 text-gray-400" />
                                )}
                              </div>
                            </Link>
                          </TableCell>
                          <TableCell
                            data-label="Name"
                            className="mobile-table-cell md:table-cell font-medium text-gray-800"
                          >
                            <Link
                              href={`/dashboard/product/${product.id}`}
                              className="hover:underline"
                            >
                              {product.title}
                            </Link>
                            {product.quotaLocked ? (
                              <span className="ml-2 inline-flex align-middle">
                                <QuotaLockedBadge />
                              </span>
                            ) : null}
                          </TableCell>
                          <TableCell
                            data-label="Status"
                            className="mobile-table-cell md:table-cell"
                          >
                            <Badge
                              variant={
                                product.adminDisabled
                                  ? 'destructive'
                                  : product.approvalStatus === 'pending'
                                    ? 'secondary'
                                    : product.approvalStatus === 'rejected' ||
                                        product.productStatus === 'pending' ||
                                        product.productStatus === 'Pending Review'
                                      ? 'destructive'
                                      : product.productStatus === 'published'
                                        ? 'default'
                                        : 'secondary'
                              }
                              className={
                                product.adminDisabled
                                  ? 'bg-amber-100 text-amber-800'
                                  : product.approvalStatus === 'pending'
                                    ? 'bg-amber-100 text-amber-800'
                                    : product.approvalStatus === 'rejected'
                                      ? 'bg-red-100 text-red-800'
                                      : product.productStatus === 'published'
                                        ? 'bg-green-100 text-green-800'
                                        : ''
                              }
                            >
                              {product.adminDisabled
                                ? 'Delisted by admin'
                                : product.approvalStatus === 'pending'
                                  ? 'Pending approval'
                                  : product.approvalStatus === 'rejected'
                                    ? 'Rejected'
                                    : product.productStatus === 'published'
                                      ? 'Online'
                                      : product.productStatus === 'pending' ||
                                          product.productStatus === 'Pending Review'
                                        ? 'Pending Review'
                                        : product.productStatus === 'draft'
                                          ? 'Draft'
                                          : product.productStatus === 'archived'
                                            ? 'Archived'
                                            : product.productStatus}
                            </Badge>
                          </TableCell>
                          <TableCell
                            data-label="SKU"
                            className="mobile-table-cell md:table-cell text-gray-600"
                          >
                            {product.sku}
                          </TableCell>
                          <TableCell
                            data-label="Stock"
                            className="mobile-table-cell md:table-cell text-gray-600"
                          >
                            {product.stock && product.stock > 0 ? (
                              <span className="text-green-600 font-semibold">
                                In stock
                              </span>
                            ) : (
                              <span className="text-red-600 font-semibold">
                                Out of stock
                              </span>
                            )}
                            {` (${product.stock || 0})`}
                          </TableCell>
                          <TableCell
                            data-label="Price"
                            className="mobile-table-cell md:table-cell text-gray-600"
                          >
                            <div className="flex flex-col items-end md:items-start">
                              {product.variations && product.variations.length > 0 ? (
                                (() => {
                                  const prices = product.variations.map((v: any) => v.salePrice && v.salePrice < v.price ? v.salePrice : v.price).filter((p: number) => p > 0);
                                  if (prices.length === 0) return <span>£{(product.salePrice || product.price || 0).toFixed(2)}</span>;
                                  const min = Math.min(...prices);
                                  const max = Math.max(...prices);
                                  return (
                                    <span className="font-semibold text-orange-600">
                                      {min === max ? `£${min.toFixed(2)}` : `£${min.toFixed(2)} - £${max.toFixed(2)}`}
                                    </span>
                                  );
                                })()
                              ) : (
                                <>
                                  {product.price !== product.salePrice &&
                                    product.salePrice && (
                                      <span className="line-through text-gray-400">
                                        £{product.price.toFixed(2)}
                                      </span>
                                    )}
                                  <span>
                                    £{(product.salePrice || product.price || 0).toFixed(2)}
                                  </span>
                                </>
                              )}
                            </div>
                          </TableCell>
                          <TableCell
                            data-label="Type"
                            className="mobile-table-cell md:table-cell lg:table-cell hidden text-gray-600"
                          >
                            {product.category}
                          </TableCell>
                          <TableCell
                            data-label="Views"
                            className="mobile-table-cell md:table-cell lg:table-cell hidden text-gray-600"
                          >
                            {product.views || 0}
                          </TableCell>
                          <TableCell
                            data-label="Date"
                            className="mobile-table-cell md:table-cell text-gray-600"
                          >
                            <div className="flex flex-col text-xs items-end md:items-start">
                              <span>
                                {formatDate(
                                  product.updatedAt || product.createdAt || ''
                                )}
                              </span>
                              <span className="text-gray-400">Last Modified</span>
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
                                  onSelect={() => {
                                    const url = `/dashboard/product/${product.id}`;
                                    window.open(url, '_blank');
                                  }}
                                >
                                  <Eye className="mr-2 h-4 w-4" />
                                  View Product
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onSelect={() =>
                                    router.push(
                                      `/dashboard/store/products/edit/${product.id}`
                                    )
                                  }
                                >
                                  <Edit className="mr-2 h-4 w-4" />
                                  Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onSelect={() => handleDuplicate(product as unknown as Product)}
                                >
                                  <Copy className="mr-2 h-4 w-4" />
                                  Duplicate
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onSelect={() => {
                                    setPromoteProduct(product as unknown as Product);
                                    setShowPromoteModal(true);
                                  }}
                                  className="text-orange-600"
                                >
                                  <Megaphone className="mr-2 h-4 w-4" />
                                  Promote
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onSelect={() => handleArchive(product.id)}
                                  className="text-gray-500"
                                >
                                  <Archive className="mr-2 h-4 w-4" />
                                  Archive
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onSelect={() => {
                                    setSelectedProduct(product.id);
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
                      )
                    })
                  ) : (
                    <TableRow className="block md:table-row">
                      <TableCell
                        colSpan={11}
                        className="h-24 text-center block md:table-cell"
                      >
                        No products found. Try adjusting your filters.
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
