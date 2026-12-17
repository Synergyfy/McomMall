import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('dashboard_access_control')
export class DashboardAccessControl {
  @PrimaryColumn({ type: 'int' })
  id: number;

  @Column({ type: 'int', default: 0 })
  version: number;

  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updatedBy: string | null;

  @Column({ name: 'updated_by_name', type: 'varchar', length: 200, nullable: true })
  updatedByName: string | null;

  @Column({ name: 'updated_by_email', type: 'varchar', length: 320, nullable: true })
  updatedByEmail: string | null;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
