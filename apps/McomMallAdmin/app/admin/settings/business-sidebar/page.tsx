import { redirect } from 'next/navigation';

/**
 * The old business-sidebar screen was a non-persistent prototype. Navigation
 * access is now managed by the real Dashboard Access feature.
 */
export default function LegacyBusinessSidebarPage() {
  redirect('/admin/dashboard-access');
}
