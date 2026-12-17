import { SetMetadata } from '@nestjs/common';
import { DASHBOARD_PAGE_METADATA } from '../dashboard-access.constants';

/**
 * Marks an API handler/controller as belonging to a catalog page. The guard
 * resolves the caller's surface from their role and denies access when the
 * page, an ancestor page, or its section is disabled for that surface.
 */
export const DashboardPage = (pageKey: string) =>
  SetMetadata(DASHBOARD_PAGE_METADATA, pageKey);
