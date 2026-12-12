import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { AccountDeletionStatus } from '@prisma/client';
import { PageQueryDto } from '../../../common/dto/pagination.dto';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class RequestAccountDeletionDto {
  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class RejectAccountDeletionDto {
  @ApiPropertyOptional({ maxLength: 500, description: 'Why the request is rejected (required)' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  note!: string;
}

export class CompleteAccountDeletionDto {
  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class AccountDeletionListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: AccountDeletionStatus })
  @IsOptional()
  @IsEnum(AccountDeletionStatus)
  status?: AccountDeletionStatus;
}
