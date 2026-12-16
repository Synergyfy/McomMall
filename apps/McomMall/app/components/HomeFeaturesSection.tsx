'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  CalendarCheck,
  Check,
  Coins,
  Gift,
  MapPin,
  Megaphone,
  Package,
  ShoppingBag,
  Sparkles,
  Store,
  Ticket,
  Zap,
} from 'lucide-react';
import { motion } from 'framer-motion';

type Feature = {
  title: string;
  description: string;
  icon: React.ElementType;
  tone: string;
};

type AudienceSection = {
  id: string;
  label: string;
  icon: React.ElementType;
  heading: string;
  description: string;
  features: Feature[];
  extras: string[];
  primaryCta: { label: string; href: string };
  secondaryCta: { label: string; href: string };
};

const SHOPPER_SECTION: AudienceSection = {
  id: 'for-shoppers',
  label: 'For Shoppers',
  icon: ShoppingBag,
  heading: 'Discover, shop and get rewarded locally.',
  description:
    'Everything you need to support your high street, save money and earn rewards along the way.',
  features: [
    {
      title: 'Local Discovery',
      description:
        'Explore nearby high streets, hidden gems, local events and community favourites around you.',
      icon: MapPin,
      tone: 'bg-orange-50 text-orange-500 border-orange-100 group-hover:bg-orange-500 group-hover:border-orange-500 group-hover:text-white',
    },
    {
      title: 'Online Marketplace',
      description:
        'Shop products and services from trusted local businesses in one easy, searchable marketplace.',
      icon: ShoppingBag,
      tone: 'bg-amber-50 text-amber-500 border-amber-100 group-hover:bg-amber-500 group-hover:border-amber-500 group-hover:text-white',
    },
    {
      title: 'Deals & Flash Sales',
      description:
        'Unlock everyday deals, exclusive coupons and limited-time flash sales from top brands.',
      icon: Zap,
      tone: 'bg-rose-50 text-rose-500 border-rose-100 group-hover:bg-rose-500 group-hover:border-rose-500 group-hover:text-white',
    },
    {
      title: 'Rewards & Cashback',
      description:
        'Earn points and cashback whenever you shop local, then redeem them on your next visit.',
      icon: Coins,
      tone: 'bg-emerald-50 text-emerald-500 border-emerald-100 group-hover:bg-emerald-500 group-hover:border-emerald-500 group-hover:text-white',
    },
    {
      title: 'Vouchers & Gift Cards',
      description:
        'Buy, send and redeem digital vouchers, coupons and branded eGift cards in seconds.',
      icon: Gift,
      tone: 'bg-sky-50 text-sky-500 border-sky-100 group-hover:bg-sky-500 group-hover:border-sky-500 group-hover:text-white',
    },
    {
      title: 'Services & Bookings',
      description:
        'Discover trusted local services and book appointments with real-time availability.',
      icon: CalendarCheck,
      tone: 'bg-violet-50 text-violet-500 border-violet-100 group-hover:bg-violet-500 group-hover:border-violet-500 group-hover:text-white',
    },
  ],
  extras: ['MCOM Wallet', 'Wishlist', 'Verified reviews', 'Direct messaging'],
  primaryCta: { label: 'Explore the Marketplace', href: '/marketplace' },
  secondaryCta: { label: 'See Customer Benefits', href: '/customer' },
};

const BUSINESS_SECTION: AudienceSection = {
  id: 'for-businesses',
  label: 'For Businesses',
  icon: Store,
  heading: 'Everything you need to grow your high street.',
  description:
    'Get discovered, sell online, fill your calendar and keep local customers coming back.',
  features: [
    {
      title: 'Digital Storefront',
      description:
        'Launch a premium, searchable merchant profile with your products, services and reviews.',
      icon: Store,
      tone: 'bg-orange-50 text-orange-500 border-orange-100 group-hover:bg-orange-500 group-hover:border-orange-500 group-hover:text-white',
    },
    {
      title: 'Products, Services & Bookings',
      description:
        'List your catalogue, take orders and manage appointments with calendar tools and QR check-in.',
      icon: Package,
      tone: 'bg-amber-50 text-amber-500 border-amber-100 group-hover:bg-amber-500 group-hover:border-amber-500 group-hover:text-white',
    },
    {
      title: 'Loyalty & Cashback',
      description:
        'Run points, tiers, time bonuses and cashback campaigns that keep customers coming back.',
      icon: Coins,
      tone: 'bg-emerald-50 text-emerald-500 border-emerald-100 group-hover:bg-emerald-500 group-hover:border-emerald-500 group-hover:text-white',
    },
    {
      title: 'Vouchers, Coupons & Gift Cards',
      description:
        'Create targeted promotions and branded eGift cards that drive repeat visits and gifting.',
      icon: Ticket,
      tone: 'bg-sky-50 text-sky-500 border-sky-100 group-hover:bg-sky-500 group-hover:border-sky-500 group-hover:text-white',
    },
    {
      title: 'Hyperlocal Marketing',
      description:
        'Reach nearby customers with geo-targeted campaigns, seasonal promotions, affiliate offers and partnerships.',
      icon: Megaphone,
      tone: 'bg-violet-50 text-violet-500 border-violet-100 group-hover:bg-violet-500 group-hover:border-violet-500 group-hover:text-white',
    },
    {
      title: 'Smart Business Tools',
      description:
        'Track performance with analytics, stock audits and a virtual business card, plus secure MCOM Pay checkout and Access Passes.',
      icon: BarChart3,
      tone: 'bg-teal-50 text-teal-500 border-teal-100 group-hover:bg-teal-500 group-hover:border-teal-500 group-hover:text-white',
    },
  ],
  extras: ['Secure MCOM Pay', 'Access Passes', 'Virtual business card', 'Support tickets'],
  primaryCta: { label: 'Grow Your Business', href: '/business' },
  secondaryCta: { label: 'View Plans & Pricing', href: '/pricing' },
};

function AudienceBlock({
  section,
  highlighted = false,
}: {
  section: AudienceSection;
  highlighted?: boolean;
}) {
  return (
    <div
      className={
        highlighted
          ? 'rounded-3xl bg-slate-50 border border-slate-100 p-4 sm:p-6 md:p-10'
          : ''
      }
    >
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5 md:gap-8 mb-6 md:mb-8">
        <div className="max-w-2xl">
          <span
            className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold tracking-[0.18em] uppercase mb-3 ${
              highlighted
                ? 'bg-slate-900 text-white'
                : 'bg-orange-50 border border-orange-200 text-orange-600'
            }`}
          >
            <section.icon className="w-3.5 h-3.5" />
            {section.label}
          </span>
          <h3 className="text-xl sm:text-2xl md:text-3xl font-black tracking-tight text-slate-900 mb-2">
            {section.heading}
          </h3>
          <p className="text-xs sm:text-sm md:text-base text-slate-500 font-medium leading-relaxed">
            {section.description}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row md:flex-col lg:flex-row gap-2.5 shrink-0">
          <Link
            href={section.primaryCta.href}
            className="group inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-slate-900 text-white font-bold text-xs sm:text-sm hover:bg-orange-500 shadow-lg shadow-slate-900/10 transition-all duration-300 active:scale-95"
          >
            {section.primaryCta.label}
            <ArrowRight
              size={15}
              className="group-hover:translate-x-1 transition-transform"
            />
          </Link>
          <Link
            href={section.secondaryCta.href}
            className="inline-flex items-center justify-center px-5 py-3 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold text-xs sm:text-sm hover:border-orange-300 hover:text-orange-600 transition-all duration-300 active:scale-95"
          >
            {section.secondaryCta.label}
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 md:gap-5">
        {section.features.map((feature, index) => {
          const Icon = feature.icon;
          return (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.4, delay: index * 0.05 }}
              className="group relative p-4 sm:p-5 md:p-6 rounded-2xl bg-white border border-slate-100 shadow-sm hover:shadow-xl hover:shadow-orange-500/5 hover:border-orange-200 transition-all duration-300 hover:-translate-y-1"
            >
              <div
                className={`w-9 h-9 sm:w-11 sm:h-11 md:w-12 md:h-12 rounded-xl flex items-center justify-center mb-3 sm:mb-4 border transition-colors duration-300 ${feature.tone}`}
              >
                <Icon className="w-[18px] h-[18px] sm:w-5 sm:h-5 md:w-[22px] md:h-[22px]" />
              </div>
              <h4 className="font-extrabold text-slate-900 text-sm sm:text-[15px] md:text-base mb-1.5 tracking-tight leading-snug">
                {feature.title}
              </h4>
              <p className="text-xs sm:text-[13px] md:text-sm text-slate-500 leading-relaxed font-medium">
                {feature.description}
              </p>
            </motion.div>
          );
        })}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
          Also included
        </span>
        {section.extras.map(extra => (
          <span
            key={extra}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-slate-600"
          >
            <Check className="w-3.5 h-3.5 text-orange-500" />
            {extra}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function HomeFeaturesSection() {
  return (
    <section id="features" className="w-full px-4 sm:px-6 py-16 md:py-24 relative">
      <div className="max-w-6xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-2xl mx-auto mb-10 md:mb-14"
        >
          <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-orange-200 bg-orange-50 text-orange-600 text-[11px] font-bold tracking-[0.2em] uppercase mb-4">
            <Sparkles size={14} />
            What You Can Do
          </span>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-black tracking-tight text-slate-900 mb-4">
            One platform.{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-500 to-amber-500">
              Everything local.
            </span>
          </h2>
          <p className="text-slate-600 text-sm sm:text-base md:text-lg font-medium leading-relaxed">
            McomMall brings your high street online — helping shoppers discover,
            save and get rewarded, while giving local businesses the tools to
            grow.
          </p>
        </motion.div>

        <div className="space-y-14 md:space-y-20">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.1 }}
            transition={{ duration: 0.5 }}
          >
            <AudienceBlock section={SHOPPER_SECTION} />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.1 }}
            transition={{ duration: 0.5 }}
          >
            <AudienceBlock section={BUSINESS_SECTION} highlighted />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
