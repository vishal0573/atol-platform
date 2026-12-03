import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class SetTrendConfigDto {
  @ApiProperty() @IsBoolean() enabled: boolean;
  @ApiProperty({ minimum: 1, maximum: 100 })
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  thresholdPct: number;
  @ApiProperty({ minimum: 7, maximum: 90 })
  @Type(() => Number)
  @IsInt()
  @Min(7)
  @Max(90)
  windowDays: number;
  @ApiProperty({ minimum: 30, maximum: 365 })
  @Type(() => Number)
  @IsInt()
  @Min(30)
  @Max(365)
  baselineDays: number;
  @ApiProperty({ minimum: 1, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  minSamples: number;
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  roles: string[];
}
