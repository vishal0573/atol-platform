import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Matches,
} from 'class-validator';
import { Trim } from '../../../common/validation/decorators';
import { PageQueryDto } from '../../../common/dto/pagination.dto';

/** Partner app: mark one of my vehicles free from a place and date, or not available (US-M21-04). */
export class SetVehicleAvailabilityDto {
  @IsBoolean()
  available: boolean;

  /** Where the vehicle will be free (6-digit PIN, M22). Required when `available` is true; the city comes from the PIN. */
  @ApiPropertyOptional({ example: '411001' })
  @IsOptional()
  @Matches(/^[1-9][0-9]{5}$/)
  pin?: string;

  /** From when it is free; default now. Ignored when `available` is false. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  availableFrom?: string;
}

export class VendorVehicleListQueryDto extends PageQueryDto {}

/** Partner app: add a vehicle I own (US-M21-04 AC1). The owner is always the signed-in vendor. */
export class CreateVendorVehicleDto {
  @Trim()
  @IsString()
  @MaxLength(20)
  regNo: string;

  @IsUUID()
  vehicleTypeId: string;
}
