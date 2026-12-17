import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ACCESS_ERROR_CODES,
  getFlatPage,
  surfaceForRole,
} from '@mcommall/dashboard-access';
import { IS_PUBLIC_KEY } from '../../../common/decorators/public.decorator';
import { DASHBOARD_PAGE_METADATA } from '../dashboard-access.constants';
import { DashboardAccessService } from '../services/dashboard-access.service';

@Injectable()
export class DashboardAccessGuard implements CanActivate {
  private readonly logger = new Logger(DashboardAccessGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly accessService: DashboardAccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const pageKey = this.reflector.getAllAndOverride<string>(
      DASHBOARD_PAGE_METADATA,
      [context.getHandler(), context.getClass()],
    );
    if (!pageKey) return true;

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const user = request.user;
    if (!user || (!user.id && !user.userId)) {
      throw new UnauthorizedException();
    }

    // The admin dashboard is never controlled by customer/business switches.
    if (String(user.role ?? '').toLowerCase() === 'admin') {
      return true;
    }

    const surface = surfaceForRole(user.role);
    if (!surface) {
      throw this.denied(pageKey);
    }
    // A page key only gates the surface(s) where that page exists. Business-only
    // controllers (e.g. voucher management) remain subject to normal role and
    // ownership checks for callers from another surface.
    if (!getFlatPage(surface, pageKey)) {
      return true;
    }

    try {
      const decision = await this.accessService.getPageDecision(
        surface,
        pageKey,
      );
      if (!decision.allowed) {
        throw this.denied(pageKey);
      }
      return true;
    } catch (error) {
      if (error instanceof ForbiddenException) throw error;
      if (error instanceof HttpException) throw error;
      this.logger.error(
        `Dashboard access decision failed for ${surface}/${pageKey}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw new ServiceUnavailableException({
        statusCode: 503,
        code: ACCESS_ERROR_CODES.UNAVAILABLE,
        message: 'Dashboard access is temporarily unavailable. Please try again.',
      });
    }
  }

  private denied(pageKey: string): ForbiddenException {
    return new ForbiddenException({
      statusCode: 403,
      code: ACCESS_ERROR_CODES.PAGE_DISABLED,
      message: 'This page is currently unavailable.',
      details: { pageKey },
    });
  }
}
