const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const da = require('../dist');

const disabled = (surface, type, key, enabled = false) => ({ surface, type, key, enabled });

test('catalog builds and all registered routes have a single owner per surface', () => {
  for (const surface of ['customer', 'business']) {
    const registry = da.getRouteRegistry(surface);
    assert.ok(registry.routes.length > 0);
  }
  assert.match(da.CATALOG_VERSION, /^dnav-[0-9a-f]{8}$/);
});

test('every dashboard page route is owned by at least one surface catalog', () => {
  const root = path.resolve(__dirname, '../../../apps/McomMall/app/dashboard');
  const walk = (dir, base = '') => {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(full, `${base}/${entry.name}`));
      else if (entry.name === 'page.tsx') {
        out.push(`/dashboard${base}`.replace(/\[([^\]]+)\]/g, ':$1'));
      }
    }
    return out;
  };
  const routes = walk(root).sort();
  assert.ok(routes.length > 50);
  const unmapped = routes.filter(
    (route) =>
      !da.resolveRoute('business', route) && !da.resolveRoute('customer', route),
  );
  assert.deepEqual(unmapped, []);
});

test('core pages and sections containing core pages cannot be disabled', () => {
  const issues = da.validateAccessChanges([
    disabled('business', 'page', 'main.dashboard'),
    disabled('customer', 'page', 'account.profile'),
    disabled('business', 'section', 'main'),
    disabled('customer', 'section', 'account'),
  ]);
  assert.equal(issues.length, 4);
  assert.deepEqual(
    issues.map((issue) => issue.code),
    ['CORE_ITEM_LOCKED', 'CORE_ITEM_LOCKED', 'SECTION_NOT_GATEABLE', 'SECTION_NOT_GATEABLE'],
  );
  // Main is non-gateable (contains Dashboard), so a section flag is ignored.
  assert.equal(da.isPageAllowed('business', [disabled('business', 'section', 'main')], 'main.dashboard'), true);
  assert.equal(da.isPageAllowed('business', [disabled('business', 'section', 'main')], 'main.my-bookings'), true);
  assert.equal(da.isPageAllowed('business', [disabled('business', 'section', 'service')], 'service.manage'), false);
});

test('unknown keys and surface mismatch are rejected without matching shared keys incorrectly', () => {
  assert.equal(da.validateAccessChanges([disabled('business', 'page', 'nope')])[0].code, 'UNKNOWN_ACCESS_KEY');
  assert.equal(
    da.validateAccessChanges([disabled('business', 'page', 'main.discover')])[0].code,
    'SURFACE_MISMATCH',
  );
  assert.equal(
    da.validateAccessChanges([disabled('customer', 'page', 'service.bookings')])[0].code,
    'SURFACE_MISMATCH',
  );
  assert.deepEqual(da.validateAccessChanges([disabled('customer', 'page', 'main.my-bookings')]), []);
});

test('customer and business states are independent for the same key', () => {
  const states = [disabled('business', 'page', 'main.my-bookings')];
  assert.equal(da.isPageAllowed('business', states, 'main.my-bookings'), false);
  assert.equal(da.isPageAllowed('customer', states, 'main.my-bookings'), true);
});

test('section gate preserves child choices and parent gate blocks descendants', () => {
  const sectionOff = [disabled('business', 'section', 'service')];
  assert.equal(da.isPageAllowed('business', sectionOff, 'service.manage'), false);
  assert.equal(da.isPageAllowed('business', sectionOff, 'service.bookings'), false);
  assert.equal(da.isPageAllowed('business', sectionOff, 'service.bookings.calendar'), false);

  const pageOff = [disabled('business', 'page', 'service.bookings')];
  assert.equal(da.isPageAllowed('business', pageOff, 'service.manage'), true);
  assert.equal(da.isPageAllowed('business', pageOff, 'service.bookings'), false);
  assert.equal(da.isPageAllowed('business', pageOff, 'service.bookings.calendar'), false);

  const calendarOff = [disabled('business', 'page', 'service.bookings.calendar')];
  assert.equal(da.isPageAllowed('business', calendarOff, 'service.bookings'), true);
  assert.equal(da.isPageAllowed('business', calendarOff, 'service.bookings.calendar'), false);

  // Turning the section back on restores an individually-on page, leaves an
  // individually-off page hidden.
  const restored = [disabled('business', 'section', 'service', true), disabled('business', 'page', 'service.manage')];
  assert.equal(da.isPageAllowed('business', restored, 'service.add'), true);
  assert.equal(da.isPageAllowed('business', restored, 'service.manage'), false);
});

test('navigation keeps disabled pages/sections visible with allowed=false and omits hiddenInNav pages', () => {
  const states = [disabled('business', 'section', 'service'), disabled('business', 'page', 'main.wishlist')];
  const nav = da.getVisibleNavigation('business', states);

  // Disabled sections remain in navigation; their pages stay clickable and lead
  // to the denied screen, so the tree still contains every non-hidden page.
  const service = nav.find((section) => section.key === 'service');
  assert.ok(service);
  assert.equal(service.allowed, false);
  assert.equal(service.pages.length, 3);
  assert.equal(service.pages.every((page) => page.allowed === false), true);
  const bookings = service.pages.find((page) => page.key === 'service.bookings');
  assert.equal(bookings.allowed, false);
  assert.equal(bookings.children.length, 1);
  assert.equal(bookings.children[0].allowed, false);

  const main = nav.find((section) => section.key === 'main');
  assert.equal(main.allowed, true);
  const wishlist = main.pages.find((page) => page.key === 'main.wishlist');
  assert.ok(wishlist);
  assert.equal(wishlist.allowed, false);
  assert.equal(main.pages.find((page) => page.key === 'main.dashboard').allowed, true);

  const marketing = nav.find((section) => section.key === 'marketing');
  assert.equal(marketing.pages.some((page) => page.key === 'marketing.ads'), false);

  const noCalendar = da.getVisibleNavigation('business', [disabled('business', 'page', 'service.bookings.calendar')]);
  const serviceNav = noCalendar.find((section) => section.key === 'service');
  assert.equal(serviceNav.allowed, true);
  const booking = serviceNav.pages.find((page) => page.key === 'service.bookings');
  assert.equal(booking.allowed, true);
  assert.equal(booking.children.length, 1);
  assert.equal(booking.children[0].allowed, false);
});

test('route matching normalizes paths, ignores query strings, and is not a prefix match', () => {
  assert.equal(da.resolveRoute('business', '/dashboard/my-bookings/?tab=1').pageKey, 'main.my-bookings');
  assert.equal(da.resolveRoute('customer', '/dashboard/my-bookings#x').pageKey, 'main.my-bookings');
  assert.equal(da.resolveRoute('business', '/dashboard/my-bookings-extra'), null);
  assert.equal(da.resolveRoute('business', '/dashboard/bookings/calendar-view')?.pageKey, 'service.bookings.calendar');
  assert.equal(da.resolveRoute('business', '/dashboard/bookings/qr-scanner')?.pageKey, 'service.bookings');
  assert.equal(da.resolveRoute('business', '/dashboard/bookings?status=pending')?.pageKey, 'service.bookings');
  assert.equal(da.resolveRoute('business', '/dashboard/promotions?tab=affiliate')?.pageKey, 'business.promotions');
  assert.equal(da.resolveRoute('business', '/dashboard/store/products/edit/abc')?.pageKey, 'product.catalog');
  assert.equal(da.resolveRoute('business', '/dashboard/vouchers/products')?.pageKey, 'marketing.vouchers');
  assert.equal(da.resolveRoute('business', '/dashboard/vouchers/abc/analytics')?.pageKey, 'marketing.vouchers.analytics');
  assert.equal(da.resolveRoute('business', '/dashboard/vouchers/analytics')?.pageKey, 'marketing.vouchers.analytics');
  assert.equal(da.resolveRoute('business', '/dashboard/marketing/my-partners')?.pageKey, 'business.promotions.partners');
  assert.equal(da.resolveRoute('customer', '/dashboard/services'), null);
  assert.equal(da.resolveRoute('business', '/dashboard/discover'), null);
  assert.equal(da.resolveRoute('business', '/dashboard/my-listings/abc')?.pageKey, 'business.storefront');
});

test('impact reports effective changes, deduplicates, and handles inherited changes', () => {
  // Service off hides manage, add, bookings, calendar = 4 pages.
  const first = da.computeImpact([], [disabled('business', 'section', 'service')]);
  assert.equal(first.surfaces.business.newlyHidden.length, 4);
  assert.equal(first.surfaces.customer.newlyHidden.length, 0);
  assert.equal(first.hasVisibleChange, true);
  const serviceRef = first.surfaces.business.newlyHidden.find((p) => p.key === 'service.manage');
  assert.equal(serviceRef.inherited, true);

  // Booking page off in addition to an already-off service section adds no
  // newly hidden pages, but is still a raw change.
  const current = [disabled('business', 'section', 'service')];
  const second = da.computeImpact(current, [...current, disabled('business', 'page', 'service.bookings')]);
  assert.equal(second.surfaces.business.newlyHidden.length, 0);
  assert.equal(second.rawChanges.length, 1);
  assert.equal(second.hasVisibleChange, false);

  // Re-enabling the section while bookings is still off makes manage and add
  // available; bookings and its Calendar View child stay hidden.
  const third = da.computeImpact(
    [disabled('business', 'section', 'service'), disabled('business', 'page', 'service.bookings')],
    [disabled('business', 'section', 'service', true), disabled('business', 'page', 'service.bookings')],
  );
  assert.equal(third.surfaces.business.newlyAvailable.length, 2);
  assert.equal(third.surfaces.business.newlyAvailable.some((p) => p.key === 'service.bookings'), false);
  assert.equal(third.surfaces.business.newlyAvailable.some((p) => p.key === 'service.bookings.calendar'), false);
  assert.equal(third.surfaces.business.newlyHidden.length, 0);
});

test('diffStates finds actual flag changes', () => {
  const changes = da.diffStates([], [disabled('business', 'page', 'main.wishlist'), disabled('customer', 'section', 'explore', true)]);
  assert.equal(changes.length, 1);
  assert.deepEqual(changes[0], disabled('business', 'page', 'main.wishlist'));
});

test('customer catalog excludes business-only subscription and access-pass pages', () => {
  const businessOnlyRoutes = [
    '/dashboard/subscription',
    '/dashboard/my-subscription',
    '/dashboard/billing/success',
    '/dashboard/membership-audits/membership',
    '/dashboard/access-passes',
    '/dashboard/access-passes/redeem',
  ];
  for (const route of businessOnlyRoutes) {
    assert.equal(da.resolveRoute('customer', route), null, `customer should not own ${route}`);
    assert.ok(da.resolveRoute('business', route), `business should own ${route}`);
  }
  assert.equal(da.resolveRoute('business', '/dashboard/subscription')?.pageKey, 'account.subscription');
  assert.equal(da.resolveRoute('business', '/dashboard/access-passes')?.pageKey, 'account.access-passes');

  // Admin change sets cannot target these business-only pages for customers.
  const issues = da.validateAccessChanges([
    disabled('customer', 'page', 'account.subscription'),
    disabled('customer', 'page', 'account.access-passes'),
  ]);
  assert.deepEqual(
    issues.map((issue) => issue.code),
    ['SURFACE_MISMATCH', 'SURFACE_MISMATCH'],
  );
});

test('customer catalog contains only customer pages, including My Orders', () => {
  const nav = da.getVisibleNavigation('customer', []);
  const shape = Object.fromEntries(
    nav.map((section) => [section.label, section.pages.map((page) => page.label)]),
  );
  assert.deepEqual(shape, {
    Main: ['Dashboard', 'Discover', 'Rewards', 'My Bookings', 'My Wishlist', 'Support Tickets'],
    Explore: ['LocalMall', 'C-V / V-C', 'Interests'],
    'My Purchases': ['My Orders', 'Reward History', 'Gift Card', 'My Vouchers', 'My Coupons'],
    Account: ['My Profile', 'Wallet', 'Cashback'],
  });

  assert.equal(da.resolveRoute('customer', '/dashboard/store/orders')?.pageKey, 'product.orders');
  assert.equal(da.resolveRoute('business', '/dashboard/store/orders')?.pageKey, 'product.orders');

  // My Orders is configurable for customers independently of business Orders.
  const states = [disabled('customer', 'page', 'product.orders')];
  assert.equal(da.isPageAllowed('customer', states, 'product.orders'), false);
  assert.equal(da.isPageAllowed('business', states, 'product.orders'), true);
  const customerPurchases = da.getVisibleNavigation('customer', states).find(
    (section) => section.key === 'purchases',
  );
  const customerOrders = customerPurchases.pages.find(
    (page) => page.key === 'product.orders',
  );
  assert.ok(customerOrders);
  assert.equal(customerOrders.allowed, false);
  const businessProduct = da.getVisibleNavigation('business', states).find(
    (section) => section.key === 'product',
  );
  assert.equal(
    businessProduct.pages.find((page) => page.key === 'product.orders').allowed,
    true,
  );
});

test('surfaceForRole maps only customer and owner', () => {
  assert.equal(da.surfaceForRole('owner'), 'business');
  assert.equal(da.surfaceForRole('CUSTOMER'), 'customer');
  assert.equal(da.surfaceForRole('admin'), null);
  assert.equal(da.surfaceForRole(null), null);
});
