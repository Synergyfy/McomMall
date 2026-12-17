import {
    LayoutDashboard,
    Layers,
    Users,
    Building2,
    ShieldCheck,
    Package,
    Briefcase,
    Clock,
    CreditCard,
    QrCode,
    Ticket,
    Gift,
    LayoutTemplate,
    GraduationCap,
    FileText,
    MessageSquare,
    Store,
    BarChart3,
    Heart,
    BadgePercent,
    Megaphone,
    MousePointerClick,
    Globe,
    SlidersHorizontal,
} from 'lucide-react';

export type NavGroupId =
    | 'overview'
    | 'commerce'
    | 'promotions'
    | 'payments'
    | 'users'
    | 'plans'
    | 'trust'
    | 'content';

export interface NavItem {
    title: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    description?: string;
    group: NavGroupId;
    hiddenFromSidebar?: boolean;
}

export interface NavGroup {
    id: NavGroupId;
    title: string;
    icon: React.ComponentType<{ className?: string }>;
    items: NavItem[];
}

export const navItems: NavItem[] = [
    { title: 'Dashboard', href: '/admin', icon: LayoutDashboard, description: 'Overview and key metrics', group: 'overview' },
    { title: 'Analytics', href: '/admin/analytics', icon: BarChart3, description: 'Deep dive into platform data', group: 'overview' },
    { title: 'Dashboard Access', href: '/admin/dashboard-access', icon: SlidersHorizontal, description: 'Turn dashboard pages and sections on or off for customers and businesses', group: 'overview' },

    { title: 'Catalog Approvals', href: '/admin/moderation', icon: ShieldCheck, description: 'Approve gift cards, vouchers and coupons before they go live', group: 'commerce' },
    { title: 'Products', href: '/admin/products', icon: Package, description: 'Manage marketplace products', group: 'commerce' },
    { title: 'Services', href: '/admin/services', icon: Briefcase, description: 'Manage service listings', group: 'commerce' },
    { title: 'Coupons & Vouchers', href: '/admin/coupons-vouchers', icon: Ticket, description: 'Manage digital coupons and vouchers', group: 'commerce' },
    { title: 'Vouchers', href: '/admin/moderation?resource=voucher-products', icon: Ticket, description: 'Review and manage business vouchers', group: 'commerce' },

    { title: 'Promotional Offers', href: '/admin/promotional-offers', icon: BadgePercent, description: 'External products and services with direct purchase links', group: 'promotions' },
    { title: 'Awin Offers', href: '/admin/affiliate-offers', icon: MousePointerClick, description: 'Awin offers, campaigns and affiliate reporting', group: 'promotions' },
    { title: 'TakeAds Offers', href: '/admin/takeads', icon: Globe, description: 'TakeAds merchants, affiliate products and performance', group: 'promotions' },
    { title: 'TakeDeals Offers', href: '/admin/takedeals', icon: Ticket, description: 'TakeDeals merchants, coupons and performance', group: 'promotions' },

    { title: 'Bookings', href: '/admin/bookings', icon: Clock, description: 'Manage service and product bookings', group: 'payments' },
    { title: 'Transactions', href: '/admin/transactions', icon: CreditCard, description: 'Financial transactions and payouts', group: 'payments' },
    { title: 'Terminal Cashback', href: '/admin/terminal-cashback', icon: QrCode, description: 'Manage QR-based terminal cashback', group: 'payments' },
    { title: 'Billing', href: '/admin/billing', icon: CreditCard, description: 'Subscription billing and invoices', group: 'payments' },
    { title: 'Loyalty Cashback', href: '/admin/campaign-cashback', icon: Gift, description: 'Manage loyalty reward programs', group: 'payments' },
    { title: 'Loyalty', href: '/admin/loyalty', icon: Heart, description: 'General loyalty settings', group: 'payments' },
    { title: 'Cashback', href: '/admin/cashback', icon: CreditCard, description: 'General cashback settings', group: 'payments' },

    { title: 'Businesses', href: '/admin/businesses', icon: Building2, description: 'Manage registered businesses', group: 'users' },
    { title: 'Customers', href: '/admin/customers', icon: Users, description: 'Manage customer accounts', group: 'users' },

    { title: 'Plans', href: '/admin/plans', icon: Layers, description: 'Manage pricing and subscription plans', group: 'plans' },
    { title: 'Access Passes', href: '/admin/access-passes', icon: Ticket, description: 'Create prepaid access passes, codes and grants', group: 'plans' },
    { title: 'Subscriptions', href: '/admin/subscriptions', icon: CreditCard, description: 'Plan subscriptions and access pass purchases', group: 'plans' },

    { title: 'Reviews', href: '/admin/reviews', icon: MessageSquare, description: 'Manage user ratings and reviews', group: 'trust' },
    { title: 'Verifications', href: '/admin/verifications', icon: ShieldCheck, description: 'Identity and business verification', group: 'trust', hiddenFromSidebar: true },

    { title: 'Templates', href: '/admin/templates', icon: LayoutTemplate, description: 'Email and document templates', group: 'content' },
    { title: 'Training Hub', href: '/admin/training', icon: GraduationCap, description: 'Staff and user training materials', group: 'content' },
    { title: 'Content', href: '/admin/content', icon: FileText, description: 'CMS and static content management', group: 'content' },
];

export const navGroups: NavGroup[] = [
    { id: 'overview', title: 'Overview & Insights', icon: LayoutDashboard, items: navItems.filter((item) => item.group === 'overview') },
    { id: 'commerce', title: 'Commerce & Catalog', icon: Store, items: navItems.filter((item) => item.group === 'commerce') },
    { id: 'promotions', title: 'Affiliates & Promotions', icon: Megaphone, items: navItems.filter((item) => item.group === 'promotions') },
    { id: 'payments', title: 'Bookings & Payments', icon: CreditCard, items: navItems.filter((item) => item.group === 'payments') },
    { id: 'users', title: 'Users', icon: Users, items: navItems.filter((item) => item.group === 'users') },
    { id: 'plans', title: 'Plans & Access', icon: Layers, items: navItems.filter((item) => item.group === 'plans') },
    { id: 'trust', title: 'Support & Trust', icon: ShieldCheck, items: navItems.filter((item) => item.group === 'trust') },
    { id: 'content', title: 'Content & Training', icon: FileText, items: navItems.filter((item) => item.group === 'content') },
];
