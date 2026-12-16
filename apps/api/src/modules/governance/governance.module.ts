import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module';
import { IdentityModule } from '../identity/identity.module';
import { OwnerRecoveryService } from './owner-recovery.service';

/** Owner authority (governance Model A): recovery, and later delayed admin appointments. */
@Module({
  imports: [IdentityModule, AccessModule],
  providers: [OwnerRecoveryService],
  exports: [OwnerRecoveryService],
})
export class GovernanceModule {}
