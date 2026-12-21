import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../users/entities/user.entity';
import { EmailModule } from '../email/email.module';
import { InstrumentCodeAccessService } from './instrument-code-access.service';

@Module({
  imports: [TypeOrmModule.forFeature([User]), EmailModule],
  providers: [InstrumentCodeAccessService],
  exports: [InstrumentCodeAccessService],
})
export class InstrumentCodeAccessModule {}
