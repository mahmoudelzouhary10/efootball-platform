import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module';
import { IdentityModule } from '../identity/identity.module';
import { GovernanceController } from './governance.controller';
import { GovernanceService } from './governance.service';
import { OwnerRecoveryService } from './owner-recovery.service';

/** Owner authority (governance Model A): recovery, and later delayed admin appointments. */
@Module({
  imports: [IdentityModule, AccessModule],
  controllers: [GovernanceController],
  providers: [OwnerRecoveryService, GovernanceService],
  exports: [OwnerRecoveryService, GovernanceService],
})
export class GovernanceModule {}
