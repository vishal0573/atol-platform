import { Module } from '@nestjs/common';
import { MatchingModule } from '../supply/matching/matching.module';
import { ScoreQueries } from './score.queries';
import { ScorecardsController } from './scorecards.controller';
import { ScorecardsService } from './scorecards.service';

/** M10 scorecards, league tables, inactive brokers and the vendor leaderboard (ATOL-601 / 602 / 615). */
@Module({
  imports: [MatchingModule],
  controllers: [ScorecardsController],
  providers: [ScoreQueries, ScorecardsService],
  exports: [ScorecardsService],
})
export class ScorecardsModule {}
