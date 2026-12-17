import type {
  Catalog,
  PageDef,
  SectionDef,
  Surface,
  SurfaceCatalog,
} from './types';

const purchasePages = (): PageDef[] => [
  {
    key: 'purchases.reward-history',
    label: 'Reward History',
    icon: 'history',
    href: '/dashboard/history/reward-history',
    routes: ['/dashboard/history/reward-history'],
  },
  {
    key: 'purchases.gift-cards',
    label: 'Gift Card',
    icon: 'credit-card',
    href: '/dashboard/history/gift-card',
    routes: [
      '/dashboard/history/gift-card',
      '/dashboard/history/gift-card/:id',
    ],
  },
  {
    key: 'purchases.vouchers',
    label: 'My Vouchers',
    icon: 'ticket',
    href: '/dashboard/history/my-vouchers',
    routes: [
      '/dashboard/history/my-vouchers',
      '/dashboard/history/my-vouchers/:id',
    ],
  },
  {
    key: 'purchases.coupons',
    label: 'My Coupons',
    icon: 'credit-card',
    href: '/dashboard/history/my-coupons',
    routes: ['/dashboard/history/my-coupons'],
  },
];

/**
 * Customer-facing "My Orders" view shares the orders route with the business
 * Orders page, but each surface owns its own independent access state.
 */
const customerOrdersPage = (): PageDef => ({
  key: 'product.orders',
  label: 'My Orders',
  icon: 'shopping-bag',
  href: '/dashboard/store/orders',
  routes: ['/dashboard/store/orders'],
});

/**
 * Business plans, subscriptions and access passes are owner-only products.
 * They must never appear in the customer catalog or be configurable for
 * customers; customers only get self-service account pages.
 */
const businessOnlyAccountPages: PageDef[] = [
  {
    key: 'account.subscription',
    label: 'My Subscription',
    icon: 'credit-card',
    href: '/dashboard/subscription',
    routes: [
      '/dashboard/subscription',
      '/dashboard/my-subscription',
      '/dashboard/billing/success',
      '/dashboard/membership-audits/membership',
    ],
  },
  {
    key: 'account.access-passes',
    label: 'Access Passes',
    icon: 'ticket',
    href: '/dashboard/access-passes',
    routes: ['/dashboard/access-passes', '/dashboard/access-passes/redeem'],
  },
];

const accountPages = (includeBusinessOnly: boolean): PageDef[] => [
  {
    key: 'account.profile',
    label: 'My Profile',
    icon: 'user',
    href: '/dashboard/my-profile',
    routes: ['/dashboard/my-profile'],
    core: true,
  },
  ...(includeBusinessOnly ? businessOnlyAccountPages : []),
  {
    key: 'account.wallet',
    label: 'Wallet',
    icon: 'wallet',
    href: '/dashboard/wallet',
    routes: ['/dashboard/wallet'],
  },
  {
    key: 'account.cashback',
    label: 'Cashback',
    icon: 'coins',
    href: '/dashboard/cashback',
    routes: ['/dashboard/cashback'],
  },
];

const businessSections: SectionDef[] = [
  {
    key: 'main',
    label: 'Main',
    icon: 'dashboard',
    pages: [
      {
        key: 'main.dashboard',
        label: 'Dashboard',
        icon: 'dashboard',
        href: '/dashboard',
        routes: ['/dashboard'],
        core: true,
      },
      {
        key: 'main.my-bookings',
        label: 'My Bookings',
        icon: 'calendar',
        href: '/dashboard/my-bookings',
        routes: ['/dashboard/my-bookings'],
      },
      {
        key: 'main.messages',
        label: 'Messages',
        icon: 'message',
        href: '/dashboard/messages',
        routes: ['/dashboard/messages'],
      },
      {
        key: 'main.wishlist',
        label: 'My Wishlist',
        icon: 'heart',
        href: '/dashboard/wishlist',
        routes: ['/dashboard/wishlist'],
      },
      {
        key: 'main.support-tickets',
        label: 'Support Tickets',
        icon: 'life-buoy',
        href: '/dashboard/support-tickets',
        routes: ['/dashboard/support-tickets'],
      },
    ],
  },
  {
    key: 'business',
    label: 'Business',
    icon: 'store',
    pages: [
      {
        key: 'business.storefront',
        label: 'My Storefront',
        icon: 'store',
        href: '/dashboard/my-business',
        routes: [
          '/dashboard/my-business',
          '/dashboard/my-listings',
          '/dashboard/my-listings/:path*',
          '/dashboard/reviews',
        ],
      },
      {
        key: 'business.localmall',
        label: 'LocalMall',
        icon: 'map-pin',
        href: '/dashboard/localmall',
        routes: ['/dashboard/localmall'],
      },
      {
        key: 'business.promotions',
        label: 'Promotions & Partnerships',
        icon: 'megaphone',
        href: '/dashboard/promotions',
        routes: ['/dashboard/promotions'],
        views: [
          { label: 'Available Promotions', href: '/dashboard/promotions' },
          {
            label: 'Affiliate Offers',
            href: '/dashboard/promotions?tab=affiliate',
          },
        ],
        children: [
          {
            key: 'business.promotions.partners',
            label: 'My Partners',
            icon: 'megaphone',
            href: '/dashboard/marketing/my-partners',
            routes: [
              '/dashboard/marketing/my-partners',
              '/dashboard/marketing/partnerships',
            ],
          },
          {
            key: 'business.promotions.requests',
            label: 'Partnership Requests',
            icon: 'megaphone',
            href: '/dashboard/marketing/partnership-requests',
            routes: ['/dashboard/marketing/partnership-requests'],
          },
        ],
      },
    ],
  },
  {
    key: 'product',
    label: 'Product',
    icon: 'package',
    pages: [
      {
        key: 'product.catalog',
        label: 'Product',
        icon: 'package',
        href: '/dashboard/store/products',
        routes: [
          '/dashboard/store',
          '/dashboard/store/products',
          '/dashboard/store/products/edit/:id',
          '/dashboard/product/:id',
        ],
      },
      {
        key: 'product.add',
        label: 'Add Product',
        icon: 'plus',
        href: '/dashboard/store/products/add-product',
        routes: ['/dashboard/store/products/add-product'],
      },
      {
        key: 'product.orders',
        label: 'Orders',
        icon: 'shopping-bag',
        href: '/dashboard/store/orders',
        routes: ['/dashboard/store/orders'],
      },
    ],
  },
  {
    key: 'service',
    label: 'Service',
    icon: 'briefcase',
    pages: [
      {
        key: 'service.manage',
        label: 'Service',
        icon: 'briefcase',
        href: '/dashboard/services',
        routes: ['/dashboard/services', '/dashboard/services/edit/:id'],
      },
      {
        key: 'service.add',
        label: 'Add Service',
        icon: 'plus',
        href: '/dashboard/services/add-service',
        routes: ['/dashboard/services/add-service'],
      },
      {
        key: 'service.bookings',
        label: 'Bookings',
        icon: 'book-open',
        href: '/dashboard/bookings',
        routes: ['/dashboard/bookings', '/dashboard/bookings/qr-scanner'],
        views: [
          { label: 'Pending', href: '/dashboard/bookings?status=pending' },
          { label: 'Approved', href: '/dashboard/bookings?status=approved' },
          { label: 'Cancelled', href: '/dashboard/bookings?status=cancelled' },
        ],
        children: [
          {
            key: 'service.bookings.calendar',
            label: 'Calendar View',
            icon: 'calendar',
            href: '/dashboard/bookings/calendar-view',
            routes: ['/dashboard/bookings/calendar-view'],
          },
        ],
      },
    ],
  },
  {
    key: 'marketing',
    label: 'Marketing',
    icon: 'megaphone',
    pages: [
      {
        key: 'marketing.affiliate-deals',
        label: 'Affiliate Deals',
        icon: 'badge-percent',
        href: '/dashboard/marketing/affiliate-deals',
        routes: ['/dashboard/marketing/affiliate-deals'],
      },
      {
        key: 'marketing.deals',
        label: 'C-V / V-C',
        icon: 'gift',
        href: '/dashboard/deals',
        routes: [
          '/dashboard/deals',
          '/dashboard/deals/create',
          '/dashboard/voucher-coupons',
          '/dashboard/coupons-vouchers',
        ],
      },
      {
        key: 'marketing.loyalty',
        label: 'Loyalty & Reward',
        icon: 'coins',
        href: '/dashboard/loyalty',
        routes: [
          '/dashboard/loyalty',
          '/dashboard/loyalty/customer',
          '/dashboard/loyalty/points/allocate',
        ],
        views: [{ label: 'Overview', href: '/dashboard/loyalty' }],
        children: [
          {
            key: 'marketing.loyalty.earning',
            label: 'Earning Rules',
            icon: 'coins',
            href: '/dashboard/loyalty/earning',
            routes: [
              '/dashboard/loyalty/earning',
              '/dashboard/loyalty/rules/create',
            ],
          },
          {
            key: 'marketing.loyalty.members',
            label: 'Members',
            icon: 'coins',
            href: '/dashboard/loyalty/members',
            routes: ['/dashboard/loyalty/members'],
          },
          {
            key: 'marketing.loyalty.offers',
            label: 'Offers',
            icon: 'coins',
            href: '/dashboard/loyalty/offers',
            routes: [
              '/dashboard/loyalty/offers',
              '/dashboard/loyalty/offers/new',
              '/dashboard/loyalty/offers/edit/:id',
            ],
          },
          {
            key: 'marketing.loyalty.time-bonus',
            label: 'Time Bonus',
            icon: 'coins',
            href: '/dashboard/loyalty/time-bonus',
            routes: [
              '/dashboard/loyalty/time-bonus',
              '/dashboard/loyalty/time-bonus/new',
            ],
          },
        ],
      },
      {
        key: 'marketing.gift-card',
        label: 'Gift Card',
        icon: 'gift',
        href: '/dashboard/gift-card',
        routes: [
          '/dashboard/gift-card',
          '/dashboard/gift-card/email-design',
          '/dashboard/gift-card/settings',
        ],
        children: [
          {
            key: 'marketing.gift-card.analytics',
            label: 'Analytics',
            icon: 'gift',
            href: '/dashboard/gift-card/analytics',
            routes: ['/dashboard/gift-card/analytics'],
          },
          {
            key: 'marketing.gift-card.templates',
            label: 'Templates',
            icon: 'gift',
            href: '/dashboard/gift-card/templates',
            routes: [
              '/dashboard/gift-card/templates',
              '/dashboard/gift-card/templates/new',
              '/dashboard/gift-card/templates/edit/:id',
            ],
          },
          {
            key: 'marketing.gift-card.assets',
            label: 'Assets',
            icon: 'gift',
            href: '/dashboard/gift-card/assets',
            routes: ['/dashboard/gift-card/assets'],
          },
          {
            key: 'marketing.gift-card.balance',
            label: 'Check Balance',
            icon: 'gift',
            href: '/dashboard/gift-card/check-balance',
            routes: ['/dashboard/gift-card/check-balance'],
          },
        ],
      },
      {
        key: 'marketing.vouchers',
        label: 'Voucher',
        icon: 'ticket',
        href: '/dashboard/vouchers',
        routes: [
          '/dashboard/vouchers',
          '/dashboard/vouchers/products',
          '/dashboard/vouchers/products/edit/:id',
          '/dashboard/vouchers/redeem',
        ],
        views: [{ label: 'Dashboard', href: '/dashboard/vouchers' }],
        children: [
          {
            key: 'marketing.vouchers.create',
            label: 'Create Voucher',
            icon: 'ticket',
            href: '/dashboard/vouchers/new',
            routes: ['/dashboard/vouchers/new'],
          },
          {
            key: 'marketing.vouchers.sold',
            label: 'Redemption Log',
            icon: 'ticket',
            href: '/dashboard/vouchers/sold',
            routes: ['/dashboard/vouchers/sold'],
          },
          {
            key: 'marketing.vouchers.analytics',
            label: 'Analytics',
            icon: 'ticket',
            href: '/dashboard/vouchers/analytics',
            routes: [
              '/dashboard/vouchers/analytics',
              '/dashboard/vouchers/:id/analytics',
            ],
          },
        ],
      },
      {
        key: 'marketing.coupons',
        label: 'Coupons',
        icon: 'ticket',
        href: '/dashboard/coupons',
        routes: [
          '/dashboard/coupons',
          '/dashboard/coupons/edit/:id',
          '/dashboard/coupons/products',
          '/dashboard/coupons/products/new',
          '/dashboard/coupons/products/edit/:id',
        ],
        views: [{ label: 'Dashboard', href: '/dashboard/coupons' }],
        children: [
          {
            key: 'marketing.coupons.create',
            label: 'Create Campaign',
            icon: 'ticket',
            href: '/dashboard/coupons/new',
            routes: ['/dashboard/coupons/new'],
          },
          {
            key: 'marketing.coupons.sold',
            label: 'Redemption Log',
            icon: 'ticket',
            href: '/dashboard/coupons/sold',
            routes: ['/dashboard/coupons/sold'],
          },
          {
            key: 'marketing.coupons.redeem',
            label: 'Redeem Coupon',
            icon: 'ticket',
            href: '/dashboard/coupons/redeem',
            routes: ['/dashboard/coupons/redeem'],
          },
          {
            key: 'marketing.coupons.analytics',
            label: 'Analytics',
            icon: 'ticket',
            href: '/dashboard/coupons/analytics',
            routes: ['/dashboard/coupons/analytics'],
          },
        ],
      },
      {
        key: 'marketing.ads',
        label: 'Ad Campaigns',
        icon: 'megaphone',
        href: '/dashboard/ad-campaign',
        routes: [
          '/dashboard/ad-campaign',
          '/dashboard/add-campaign',
          '/dashboard/add-new-add',
        ],
        hiddenInNav: true,
      },
    ],
  },
  {
    key: 'purchases',
    label: 'My Purchases',
    icon: 'history',
    pages: purchasePages(),
  },
  {
    key: 'account',
    label: 'Account',
    icon: 'user',
    pages: accountPages(true),
  },
];

const customerSections: SectionDef[] = [
  {
    key: 'main',
    label: 'Main',
    icon: 'dashboard',
    pages: [
      {
        key: 'main.dashboard',
        label: 'Dashboard',
        icon: 'dashboard',
        href: '/dashboard',
        routes: ['/dashboard'],
        core: true,
      },
      {
        key: 'main.discover',
        label: 'Discover',
        icon: 'compass',
        href: '/dashboard/discover',
        routes: ['/dashboard/discover'],
      },
      {
        key: 'main.rewards',
        label: 'Rewards',
        icon: 'star',
        href: '/dashboard/rewards',
        routes: ['/dashboard/rewards'],
      },
      {
        key: 'main.my-bookings',
        label: 'My Bookings',
        icon: 'calendar',
        href: '/dashboard/my-bookings',
        routes: ['/dashboard/my-bookings'],
      },
      {
        key: 'main.wishlist',
        label: 'My Wishlist',
        icon: 'heart',
        href: '/dashboard/wishlist',
        routes: ['/dashboard/wishlist'],
      },
      {
        key: 'main.support-tickets',
        label: 'Support Tickets',
        icon: 'life-buoy',
        href: '/dashboard/support-tickets',
        routes: ['/dashboard/support-tickets'],
      },
    ],
  },
  {
    key: 'explore',
    label: 'Explore',
    icon: 'compass',
    pages: [
      {
        key: 'explore.localmall',
        label: 'LocalMall',
        icon: 'map-pin',
        href: '/dashboard/localmall',
        routes: ['/dashboard/localmall'],
      },
      {
        key: 'explore.deals',
        label: 'C-V / V-C',
        icon: 'gift',
        href: '/dashboard/deals',
        routes: [
          '/dashboard/deals',
          '/dashboard/deals/create',
          '/dashboard/voucher-coupons',
          '/dashboard/coupons-vouchers',
        ],
      },
      {
        key: 'explore.interests',
        label: 'Interests',
        icon: 'interest',
        href: '/dashboard/interests',
        routes: ['/dashboard/interests'],
      },
    ],
  },
  {
    key: 'purchases',
    label: 'My Purchases',
    icon: 'history',
    pages: [customerOrdersPage(), ...purchasePages()],
  },
  {
    key: 'account',
    label: 'Account',
    icon: 'user',
    pages: accountPages(false),
  },
];

export const DASHBOARD_CATALOG: Catalog = {
  surfaces: {
    business: { sections: businessSections },
    customer: { sections: customerSections },
  },
};

export function getSurfaceCatalog(surface: Surface): SurfaceCatalog {
  return DASHBOARD_CATALOG.surfaces[surface];
}

/** 32-bit FNV-1a over the canonical catalog JSON. Stable across builds. */
export function computeCatalogVersion(catalog: Catalog = DASHBOARD_CATALOG): string {
  const input = JSON.stringify(catalog);
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `dnav-${hash.toString(16).padStart(8, '0')}`;
}

export const CATALOG_VERSION = computeCatalogVersion();
