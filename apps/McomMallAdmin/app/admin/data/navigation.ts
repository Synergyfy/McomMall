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
    Handshake,
    Heart,
    BadgePercent,
    Megaphone,
    MousePointerClick,
    Globe,
} from 'lucide-react';

export type NavGroupId =
    | 'overview'
    | 'commerce'
    | 'promotions'
    | 'payments'
    | 'people'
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

    { title: 'Catalog Approvals', href: '/admin/moderation', icon: ShieldCheck, description: 'Approve gift cards, vouchers and coupons before they go live', group: 'commerce' },
    { title: 'Products', href: '/admin/products', icon: Package, description: 'Manage marketplace products', group: 'commerce' },
    { title: 'Services', href: '/admin/services', icon: Briefcase, description: 'Manage service listings', group: 'commerce' },
    { title: 'Coupons & Vouchers', href: '/admin/coupons-vouchers', icon: Ticket, description: 'Manage digital coupons and vouchers', group: 'commerce' },
    { title: 'Vouchers', href: '/admin/moderation?resource=voucher-products', icon: Ticket, description: 'Review and manage business vouchers', group: 'commerce' },

    { title: 'Promotional Offers', href: '/admin/promotional-offers', icon: BadgePercent, description: 'External products and services with direct purchase links', group: 'promotions' },
    { title: 'Awin Offers', href: '/admin/affiliate-offers', icon: MousePointerClick, description: 'Awin-tracked offers (kept for later configuration)', group: 'promotions' },
    { title: 'Promotional Campaigns', href: '/admin/promotional-campaigns', icon: Megaphone, description: 'Campaigns available to selected businesses', group: 'promotions' },
    { title: 'Affiliate Reporting', href: '/admin/affiliate', icon: MousePointerClick, description: 'Clicks, transactions and commission attribution', group: 'promotions' },
    { title: 'TakeAds Marketing', href: '/admin/takeads', icon: Globe, description: 'TakeAds merchants, affiliate products and performance', group: 'promotions' },
    { title: 'TakeDeals Affiliate', href: '/admin/takedeals', icon: Ticket, description: 'TakeDeals merchants, coupons and performance', group: 'promotions' },

    { title: 'Bookings', href: '/admin/bookings', icon: Clock, description: 'Manage service and product bookings', group: 'payments' },
    { title: 'Transactions', href: '/admin/transactions', icon: CreditCard, description: 'Financial transactions and payouts', group: 'payments' },
    { title: 'Terminal Cashback', href: '/admin/terminal-cashback', icon: QrCode, description: 'Manage QR-based terminal cashback', group: 'payments' },
    { title: 'Billing', href: '/admin/billing', icon: CreditCard, description: 'Subscription billing and invoices', group: 'payments' },
    { title: 'Loyalty Cashback', href: '/admin/campaign-cashback', icon: Gift, description: 'Manage loyalty reward programs', group: 'payments' },
    { title: 'Loyalty', href: '/admin/loyalty', icon: Heart, description: 'General loyalty settings', group: 'payments' },
    { title: 'Cashback', href: '/admin/cashback', icon: CreditCard, description: 'General cashback settings', group: 'payments' },

    { title: 'Users', href: '/admin/users', icon: Users, description: 'Manage platform users', group: 'people' },
    { title: 'Businesses', href: '/admin/businesses', icon: Building2, description: 'Manage registered businesses', group: 'people' },
    { title: 'Memberships', href: '/admin/memberships', icon: Users, description: 'VIP and community memberships', group: 'people' },
    { title: 'Partnerships', href: '/admin/partnerships', icon: Handshake, description: 'Manage B2B partnerships', group: 'people' },
    { title: 'Team', href: '/admin/team', icon: Users, description: 'Manage admin team and permissions', group: 'people' },
    { title: 'Plans', href: '/admin/plans', icon: Layers, description: 'Manage pricing and subscription plans', group: 'people' },
    { title: 'Access Passes', href: '/admin/access-passes', icon: Ticket, description: 'Create prepaid access passes, codes and grants', group: 'people' },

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
    { id: 'people', title: 'People & Relationships', icon: Users, items: navItems.filter((item) => item.group === 'people') },
    { id: 'trust', title: 'Support & Trust', icon: ShieldCheck, items: navItems.filter((item) => item.group === 'trust') },
    { id: 'content', title: 'Content & Training', icon: FileText, items: navItems.filter((item) => item.group === 'content') },
];
