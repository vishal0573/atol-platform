import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Allow, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';

export class SaveLadderDto {
  @ApiProperty({
    description: 'The ladder document (timeBasis and profiles); the server sets the version',
  })
  @Allow() // validated by the registry schema so field errors carry paths
  config: unknown;

  @ApiProperty({ description: 'Version the editor loaded; a different live version answers 409' })
  @IsInt()
  @Min(0)
  expectedVersion!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class LadderChainQueryDto {
  @ApiProperty()
  @IsUUID()
  branchId!: string;
}
