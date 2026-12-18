import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module';
import { PlayersModule } from '../players/players.module';
import { EntryService } from './entry.service';
import { CompetitionController } from './competition.controller';
import { CompetitionService } from './competition.service';
import { RuleExceptionService } from './rule-exception.service';

/** Competitions (Phase 03). Owns competitions, rule versions, rule exceptions and competition staff. */
@Module({
  imports: [AccessModule, PlayersModule],
  controllers: [CompetitionController],
  providers: [CompetitionService, EntryService, RuleExceptionService],
  exports: [CompetitionService, EntryService, RuleExceptionService],
})
export class CompetitionsModule {}
