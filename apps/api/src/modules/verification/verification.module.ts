import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module';
import { GameIdentityService } from './game-identity.service';
import { VerificationController } from './verification.controller';

/** Game ID verification and the eligibility policy (P02-04). */
@Module({
  imports: [MediaModule],
  controllers: [VerificationController],
  providers: [GameIdentityService],
  exports: [GameIdentityService],
})
export class VerificationModule {}
