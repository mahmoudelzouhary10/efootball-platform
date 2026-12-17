import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module';
import { IdentityModule } from '../identity/identity.module';
import { VerificationModule } from '../verification/verification.module';
import { OrganizerController } from './organizer.controller';
import { OrganizerService } from './organizer.service';

/** Organizer tiers (P02-05). Separate from platform roles: no tier grants a permission. */
@Module({
  imports: [IdentityModule, AccessModule, VerificationModule],
  controllers: [OrganizerController],
  providers: [OrganizerService],
  exports: [OrganizerService],
})
export class OrganizersModule {}
