import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module';
import { ClansModule } from '../clans/clans.module';
import { PlayersModule } from '../players/players.module';
import { ClanEntryService } from './clan-entry.service';
import { DrawService } from './draw.service';
import { EntryService } from './entry.service';
import { CompetitionController } from './competition.controller';
import { CompetitionService } from './competition.service';
import { RuleExceptionService } from './rule-exception.service';

/** Competitions (Phase 03). Owns competitions, rule versions, rule exceptions and competition staff. */
@Module({
  imports: [AccessModule, PlayersModule, ClansModule],
  controllers: [CompetitionController],
  providers: [
    CompetitionService,
    EntryService,
    RuleExceptionService,
    ClanEntryService,
    DrawService,
  ],
  exports: [CompetitionService, EntryService, RuleExceptionService, ClanEntryService, DrawService],
})
export class CompetitionsModule {}
