import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('dashboard_access_states')
export class DashboardAccessStateEntity {
  @PrimaryColumn({ type: 'varchar', length: 16 })
  surface: string;

  @PrimaryColumn({ name: 'entity_type', type: 'varchar', length: 16 })
  type: string;

  @PrimaryColumn({ name: 'entity_key', type: 'varchar', length: 128 })
  key: string;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updatedBy: string | null;

  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'now()' })
  updatedAt: Date;
}
