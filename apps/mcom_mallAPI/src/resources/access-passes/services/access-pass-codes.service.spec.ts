// @nestjs/schedule v12 ships ESM-only; stub the decorator surface for Jest.
jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: { EVERY_MINUTE: '* * * * *', EVERY_HOUR: '0 * * * *' },
}));

import { BadRequestException } from '@nestjs/common';
import { AccessPassCodesService } from './access-pass-codes.service';
import { AccessPassCodeStatus } from '../enums/access-pass.enums';

describe('AccessPassCodesService', () => {
  it('generates readable MCOM codes without ambiguous characters', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 25; i += 1) {
      const code = AccessPassCodesService.generateCode();
      expect(code).toMatch(/^MCOM-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
      expect(code.slice('MCOM-'.length)).not.toMatch(/[01IO]/);
      seen.add(code);
    }
    expect(seen.size).toBe(25);
  });

  it('does not allow maxUses below the number of times already used', async () => {
    const codes = {
      findOne: jest.fn().mockResolvedValue({
        id: 'code-1',
        timesUsed: 3,
        maxUses: 5,
        status: AccessPassCodeStatus.ACTIVE,
      }),
    };
    const service = new AccessPassCodesService(
      codes as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    await expect(
      service.update('code-1', { maxUses: 2 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
