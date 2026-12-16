import { Module } from '@nestjs/common';
import { VerificationModule } from '../verification/verification.module';
import { MediaModule } from '../media/media.module';
import { PlayersController } from './players.controller';
import { PlayersService } from './players.service';

@Module({
  imports: [MediaModule, VerificationModule],
  controllers: [PlayersController],
  providers: [PlayersService],
  exports: [PlayersService],
})
export class PlayersModule {}
