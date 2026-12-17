import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { CATALOG_VERSION } from '@mcommall/dashboard-access';
import {
  DASHBOARD_PREVIEW_AUDIENCE,
  DASHBOARD_PREVIEW_TYPE,
} from '../dashboard-access.constants';

interface PreviewTokenPayload {
  sub: string;
  email?: string | null;
  name?: string | null;
  role?: string | null;
  typ: string;
  aud: string;
  exp?: number;
}

/**
 * The preview token is signed with a derived secret, so it can never be
 * accepted by the normal JwtStrategy/passport guard. It only authorises the
 * data-free preview shell.
 */
@Injectable()
export class DashboardPreviewTokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async mint(actor: {
    id: string;
    email?: string | null;
    name?: string | null;
    role?: string | null;
  }) {
    const token = await this.jwt.signAsync(
      {
        sub: actor.id,
        email: actor.email ?? null,
        name: actor.name ?? null,
        role: actor.role ?? null,
        typ: DASHBOARD_PREVIEW_TYPE,
      },
      {
        secret: this.getPreviewSecret(),
        audience: DASHBOARD_PREVIEW_AUDIENCE,
        expiresIn: '10m',
      },
    );
    const decoded = this.jwt.decode(token) as { exp?: number };
    return {
      token,
      expiresAt: decoded.exp ? decoded.exp * 1000 : Date.now() + 10 * 60 * 1000,
      catalogVersion: CATALOG_VERSION,
    };
  }

  async verify(token: string) {
    let payload: PreviewTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<PreviewTokenPayload>(token, {
        secret: this.getPreviewSecret(),
        audience: DASHBOARD_PREVIEW_AUDIENCE,
      });
    } catch {
      throw new UnauthorizedException({
        statusCode: 401,
        code: 'DASHBOARD_PREVIEW_TOKEN_INVALID',
        message: 'Preview session expired or invalid. Reopen the preview.',
      });
    }

    if (
      payload.typ !== DASHBOARD_PREVIEW_TYPE ||
      String(payload.role ?? '').toLowerCase() !== 'admin'
    ) {
      throw new UnauthorizedException({
        statusCode: 401,
        code: 'DASHBOARD_PREVIEW_TOKEN_INVALID',
        message: 'Preview session expired or invalid. Reopen the preview.',
      });
    }

    return {
      ok: true,
      catalogVersion: CATALOG_VERSION,
      expiresAt: payload.exp ? payload.exp * 1000 : null,
    };
  }

  private getPreviewSecret(): string {
    const base = this.config.get<string>('JWT_SECRET') || process.env.JWT_SECRET;
    if (!base) {
      throw new ServiceUnavailableException({
        statusCode: 503,
        code: 'DASHBOARD_PREVIEW_UNAVAILABLE',
        message: 'Preview signing is not configured.',
      });
    }
    return `${base}:dashboard-preview`;
  }
}
