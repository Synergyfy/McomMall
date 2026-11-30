import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { AbstractBaseEntity } from '../../../database/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import { AccessPassPlan } from './access-pass-plan.entity';
import { AccessPassCodeStatus } from '../enums/access-pass.enums';

/**
 * Redemption inventory. A code unlocks the plan it points at; the pass itself
 * is created as an `access_pass_grants` row when the code is redeemed.
 */
@Entity('access_pass_codes')
@Index('IDX_access_pass_codes_status_expiry', ['status', 'expiresAt'])
@Index('IDX_access_pass_codes_plan_status', ['planId', 'status'])
@Index('IDX_access_pass_codes_assigned_email', ['assignedEmail'])
export class AccessPassCode extends AbstractBaseEntity {
  @ApiProperty({ example: 'MCOM-7K9P-2XQ4' })
  @Column({ unique: true })
  code: string;

  @ApiProperty({ description: 'Plan this code unlocks' })
  @Column({ name: 'plan_id', type: 'uuid' })
  planId: string;

  @ManyToOne(() => AccessPassPlan, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'plan_id' })
  plan: AccessPassPlan;

  @ApiProperty({ nullable: true, description: 'Optional recipient email' })
  @Column({ name: 'assigned_email', type: 'varchar', nullable: true })
  assignedEmail: string | null;

  @ApiProperty({ nullable: true, description: 'Optional bound user id' })
  @Column({ name: 'assigned_user_id', type: 'uuid', nullable: true })
  assignedUserId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_user_id' })
  assignedUser: User | null;

  @ApiProperty({
    example: false,
    description: 'Only the assigned email/user may redeem this code',
  })
  @Column({ name: 'restrict_to_assigned_user', default: false })
  restrictToAssignedUser: boolean;

  @ApiProperty({ enum: AccessPassCodeStatus, example: 'active' })
  @Column({
    type: 'enum',
    enum: AccessPassCodeStatus,
    default: AccessPassCodeStatus.ACTIVE,
  })
  status: AccessPassCodeStatus;

  @ApiProperty({ example: 1 })
  @Column({ name: 'max_uses', type: 'int', default: 1 })
  maxUses: number;

  @ApiProperty({ example: 0 })
  @Column({ name: 'times_used', type: 'int', default: 0 })
  timesUsed: number;

  @ApiProperty({
    nullable: true,
    description: 'Expiry of the code itself, not the pass it grants',
  })
  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt: Date | null;

  @ApiProperty({ nullable: true })
  @Column({ type: 'text', nullable: true })
  note: string | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'created_by_admin_id', type: 'uuid', nullable: true })
  createdByAdminId: string | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'last_used_at', type: 'timestamptz', nullable: true })
  lastUsedAt: Date | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'email_sent_at', type: 'timestamptz', nullable: true })
  emailSentAt: Date | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'revoked_reason', type: 'text', nullable: true })
  revokedReason: string | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'revoked_by_admin_id', type: 'uuid', nullable: true })
  revokedByAdminId: string | null;
}
