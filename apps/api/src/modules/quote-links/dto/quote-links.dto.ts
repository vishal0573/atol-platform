import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { Trim } from '../../../common/validation/decorators';
import { AvailabilityDto } from '../../quotes/dto/quotes.dto';

export class IssueQuoteLinkDto {
  @ApiProperty() @IsUUID() vendorId!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() placementId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() enquiryId?: string;
}

export class LinkQuoteDto {
  @ApiProperty({ description: 'Rate per vehicle in paise' })
  @IsInt()
  @Min(1)
  @Max(10_000_000_000)
  ratePaise!: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(500) qtyAvailable?: number;
  @ApiPropertyOptional({ enum: AvailabilityDto })
  @IsOptional()
  @IsEnum(AvailabilityDto)
  availability?: AvailabilityDto;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(300) remarks?: string;
}

export class LinkDeclineDto {
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(200) reason?: string;
}
