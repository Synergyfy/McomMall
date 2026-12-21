export enum InstrumentShareRole {
  /** Gifted card/voucher sent to a recipient at purchase time. */
  RECIPIENT = 'recipient',
  /** Additional friend invited to share the same balance. */
  SHARED = 'shared',
}

export enum InstrumentShareStatus {
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  DECLINED = 'declined',
  REVOKED = 'revoked',
}
