'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Heart, ShoppingCart, Star, Eye } from 'lucide-react';
import { useSelector } from 'react-redux';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { PromotionalItem } from '@/lib/listing-data';
import { useMarketplaceContext } from '@/context/MarketplaceContext';
import {
  useAddToWishlist,
  useGetWishlist,
  useRemoveFromWishlist,
} from '@/service/wishlist/hook';
import { RootState } from '@/service/store/store';

interface ProductCardProps {
  product: PromotionalItem;
  viewMode?: 'grid' | 'list';
}

export default function ProductCard({ product, viewMode = 'grid' }: ProductCardProps) {
  const router = useRouter();
  const { setSelectedItem } = useMarketplaceContext();
  const { accessToken } = useSelector((state: RootState) => state.auth);
  const { data: wishlist } = useGetWishlist();
  const { mutateAsync: addToWishlist, isPending: isAddingToWishlist } =
    useAddToWishlist();
  const { mutateAsync: removeFromWishlist, isPending: isRemovingFromWishlist } =
    useRemoveFromWishlist();
  const isWishlistPending = isAddingToWishlist || isRemovingFromWishlist;

  const productId = product.id != null ? String(product.id) : '';
  const isInWishlist = Boolean(
    wishlist?.items?.some((item) => {
      const itemId = item.product?.id ?? item.service?.id;
      return itemId != null && String(itemId) === productId;
    }),
  );

  const isVoucherLike = ['vouchers', 'gift-cards', 'coupons'].includes(product.category.toLowerCase()) || 
                       (product.link && (product.link.includes('/vouchers/') || product.link.includes('/gift-cards/') || product.link.includes('/coupons/')));

  const discountPercentage = product.discountedPrice
    ? Math.round(((product.price - product.discountedPrice) / product.price) * 100)
    : 0;

  const isOutOfStock = product.items_left === 0;
  const isLowStock = product.items_left > 0 && product.items_left < 5;

  const rating = product.averageRating || 0;
  const reviewCount = product.reviewCount || 0;

  const productLink = product.link || `/products/${product.id}`;

  const handleProductClick = () => {
    setSelectedItem(product);
  };

  const handleWishlistToggle = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!productId) return;
    if (!accessToken) {
      toast.error('Please sign in to add items to your wishlist.');
      return;
    }

    try {
      if (isInWishlist) {
        await removeFromWishlist(productId);
        toast.success('Removed from your wishlist.');
      } else {
        await addToWishlist({ productId });
        toast.success(`${product.title} added to your wishlist.`);
      }
    } catch (error: any) {
      toast.error(error?.message || 'Failed to update wishlist.');
    }
  };

  const handleViewProduct = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedItem(product);
    router.push(productLink);
  };

  const wishlistButtonLabel = isInWishlist
    ? `Remove ${product.title} from wishlist`
    : `Add ${product.title} to wishlist`;

  if (viewMode === 'list') {
    return (
      <div className="group flex flex-col sm:flex-row bg-white rounded-xl border border-gray-100 hover:shadow-lg transition-all duration-300 overflow-hidden">
        <div className="relative w-full sm:w-64 h-64 sm:h-auto flex-shrink-0 bg-gray-50 overflow-hidden">
          <img
            src={product.image}
            alt={product.title}
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
          />
          <div className="absolute top-3 left-3 flex gap-2 z-10">
            {discountPercentage > 0 && (
              <Badge className="bg-red-500 hover:bg-red-600 text-white border-0 rounded-md px-2 py-1">
                -{discountPercentage}%
              </Badge>
            )}
            {isOutOfStock && (
              <Badge className="bg-gray-800 text-white border-0 rounded-md px-2 py-1">
                Out of Stock
              </Badge>
            )}
            {isLowStock && (
              <Badge className="bg-orange-500 text-white border-0 rounded-md px-2 py-1">
                Only {product.items_left} left
              </Badge>
            )}
          </div>
        </div>
        <div className="flex flex-col flex-grow p-6">
          {/* List view content... (kept same) */}
          <div className="flex justify-between items-start mb-2">
            <span className="text-sm text-gray-500 font-medium">{product.category}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={wishlistButtonLabel}
              aria-pressed={isInWishlist}
              title={isInWishlist ? 'Remove from wishlist' : 'Add to wishlist'}
              disabled={isWishlistPending}
              onClick={handleWishlistToggle}
              className={cn(
                "h-8 w-8 hover:text-red-500 hover:bg-red-50 rounded-full",
                isInWishlist ? "text-red-500" : "text-gray-400",
              )}
            >
              <Heart className={cn("h-5 w-5", isInWishlist && "fill-red-500 text-red-500")} />
            </Button>
          </div>
          <Link href={productLink} onClick={handleProductClick} className="group-hover:text-primary transition-colors">
            <h3 className="text-xl font-bold text-gray-900 mb-2 line-clamp-1">{product.title}</h3>
          </Link>
          <div className="flex items-center space-x-1 mb-4">
            {[...Array(5)].map((_, i) => (
              <Star
                key={i}
                className={cn(
                  "w-4 h-4",
                  i < Math.floor(rating) ? "text-yellow-400 fill-yellow-400" : "text-gray-200"
                )}
              />
            ))}
            <span className="text-sm text-gray-500 ml-2">({reviewCount} reviews)</span>
          </div>
          <div className="flex items-baseline space-x-3 mb-6">
            <span className="text-2xl font-bold text-gray-900">
              £{Number(product.discountedPrice || product.price || 0).toFixed(2)}
            </span>
            {product.discountedPrice && (
              <span className="text-lg text-gray-400 line-through">
                £{Number(product.price || 0).toFixed(2)}
              </span>
            )}
          </div>
          <div className="mt-auto flex items-center gap-3">
            <Link href={productLink} onClick={handleProductClick} className="flex-1">
              <Button className="w-full bg-primary hover:bg-primary/90 text-white font-semibold shadow-md hover:shadow-lg transition-all">
                <ShoppingCart className="w-4 h-4 mr-2" />
                {isVoucherLike ? 'Buy Now' : 'Add to Cart'}
              </Button>
            </Link>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={`View ${product.title}`}
              title="View product"
              onClick={handleViewProduct}
              className="border-gray-200 hover:border-primary hover:text-primary"
            >
              <Eye className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const minPrice = product.fixedAmounts && product.fixedAmounts.length > 0 
    ? Math.min(...product.fixedAmounts) 
    : (product.minCustomAmount || product.price);

  const hasMultiplePrices = (product.fixedAmounts && product.fixedAmounts.length > 1) || product.allowCustomAmount;

  // Grid View - Enforced Sizing
  return (
    <div className="group bg-white hover:shadow-[0_0_10px_rgba(0,0,0,0.1)] transition-all duration-200 overflow-hidden flex flex-col h-[320px] md:h-[380px] relative w-full border border-transparent hover:border-gray-200">
      {/* Image Container - Fixed Height */}
      <div className="relative h-[160px] md:h-[220px] w-full bg-gray-50 overflow-hidden flex-shrink-0">
        <img
          src={product.image}
          alt={product.title}
          className={cn("absolute inset-0 h-full w-full", 
            "object-contain p-2 transition-transform duration-300 group-hover:scale-105",
            isOutOfStock && "grayscale opacity-70"
          )}
        />

        {/* Badges */}
        <div className="absolute top-0 left-0 flex flex-col gap-1 z-10">
          {discountPercentage > 0 && (
            <Badge className="bg-orange-500 rounded-none text-white border-0 text-[10px] md:text-xs px-2 py-0.5 font-bold tracking-tight">
              -{discountPercentage}%
            </Badge>
          )}
          {product.bonusAmount && (
            <Badge className="bg-green-600 hover:bg-green-700 text-white border-0 shadow-sm text-[10px] md:text-xs px-1.5 py-0 md:px-2 md:py-0.5">
              Bonus
            </Badge>
          )}
          {isOutOfStock && (
            <Badge className="bg-gray-900 text-white border-0 shadow-sm text-[10px] md:text-xs px-1.5 py-0">
              Out of Stock
            </Badge>
          )}
          {!isOutOfStock && isLowStock && (
            <Badge className="bg-orange-500 text-white border-0 shadow-sm animate-pulse text-[10px] md:text-xs px-1.5 py-0">
              Only {product.items_left} left
            </Badge>
          )}
        </div>

        {/* Hover Actions */}
        <div className="absolute top-3 right-3 flex flex-col gap-2 translate-x-10 opacity-0 group-hover:translate-x-0 group-hover:opacity-100 focus-within:translate-x-0 focus-within:opacity-100 transition-all duration-300 z-10">
          <Button
            type="button"
            variant="secondary"
            size="icon"
            aria-label={wishlistButtonLabel}
            aria-pressed={isInWishlist}
            title={isInWishlist ? 'Remove from wishlist' : 'Add to wishlist'}
            disabled={isWishlistPending}
            onClick={handleWishlistToggle}
            className={cn(
              "h-9 w-9 bg-white hover:bg-red-50 shadow-md rounded-full transition-colors",
              isInWishlist
                ? "text-red-500 hover:text-red-500"
                : "text-gray-600 hover:text-red-500",
            )}
          >
            <Heart className={cn("h-4 w-4", isInWishlist && "fill-red-500 text-red-500")} />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="icon"
            aria-label={`View ${product.title}`}
            title="View product"
            onClick={handleViewProduct}
            className="h-9 w-9 bg-white hover:bg-blue-50 text-gray-600 hover:text-blue-500 shadow-md rounded-full transition-colors"
          >
            <Eye className="h-4 w-4" />
          </Button>
        </div>

        {/* Quick Add Overlay */}
        {!isOutOfStock && (
          <div className="absolute bottom-0 left-0 right-0 p-2 md:p-4 translate-y-full group-hover:translate-y-0 transition-transform duration-300 bg-white/90 backdrop-blur-sm border-t border-gray-100 flex justify-center">
            <Link href={productLink} onClick={handleProductClick} className="w-full">
              <Button size="sm" className="w-full bg-primary text-white hover:bg-primary/90 text-xs h-8 md:h-10 md:text-sm">
                <ShoppingCart className="w-3 h-3 md:w-4 md:h-4 mr-1 md:mr-2" /> 
                {isVoucherLike ? 'Buy Now' : 'Add to Cart'}
              </Button>
            </Link>
          </div>
        )}
      </div>

      {/* Product Details - Flex Grow to fill height */}
      <div className="p-3 flex flex-col flex-grow bg-white">
        <Link href={productLink} onClick={handleProductClick} className="block mb-1">
          <h3 className="text-[13px] md:text-[15px] font-normal text-gray-800 line-clamp-2 hover:text-orange-500 transition-colors leading-tight h-[2.5rem]" title={product.title}>
            {product.title}
          </h3>
        </Link>

        {/* Rating */}
        <div className="flex items-center mb-1 md:mb-3">
          {[...Array(5)].map((_, i) => (
            <Star
              key={i}
              className={cn(
                "w-3 h-3 md:w-3.5 md:h-3.5",
                i < Math.floor(rating) ? "text-yellow-400 fill-yellow-400" : "text-gray-200"
              )}
            />
          ))}
          <span className="text-[10px] md:text-xs text-gray-400 ml-1">({reviewCount})</span>
        </div>

        {/* Price - Pushed to bottom */}
        <div className="mt-auto flex flex-col justify-end pt-1">
          <span className="text-lg md:text-xl font-bold text-gray-900 tracking-tight">
            {hasMultiplePrices && <span className="text-[10px] font-normal text-gray-500 mr-1 uppercase">From</span>}
            £{Number(product.discountedPrice || minPrice || 0).toFixed(2)}
            {product.pricingModel === 'perHour' && <span className="text-xs font-medium text-gray-500"> / hr</span>}
          </span>
          {product.discountedPrice && (
            <span className="text-[11px] md:text-xs text-gray-400 line-through decoration-gray-400">
              £{Number(minPrice || 0).toFixed(2)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
