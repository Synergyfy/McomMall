/**
 * Jest runs in CommonJS mode, while @nestjs/schedule v12 ships an ESM entry
 * point. Any service that pulls in the capability chain (which reaches the
 * access-pass email outbox) would otherwise fail to parse before its tests run.
 *
 * The decorators are irrelevant to unit tests, so provide a lightweight stub.
 */
jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: {
    EVERY_MINUTE: '* * * * *',
    EVERY_5_MINUTES: '*/5 * * * *',
    EVERY_HOUR: '0 * * * *',
    EVERY_DAY_AT_2AM: '0 2 * * *',
    EVERY_DAY_AT_3AM: '0 3 * * *',
  },
  ScheduleModule: {
    forRoot: () => ({ module: class ScheduleModuleStub {} }),
  },
}));
