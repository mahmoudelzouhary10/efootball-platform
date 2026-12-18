import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module';
import { CompetitionController } from './competition.controller';
import { CompetitionService } from './competition.service';

/** Competitions (Phase 03). Owns competitions, rule versions, rule exceptions and competition staff. */
@Module({
  imports: [AccessModule],
  controllers: [CompetitionController],
  providers: [CompetitionService],
  exports: [CompetitionService],
})
export class CompetitionsModule {}
