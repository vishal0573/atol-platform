import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsDateString, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PageQueryDto } from '../../../common/dto/pagination.dto';

const bool = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

export class BenchmarkQueryDto {
  @ApiProperty() @IsUUID() routeId: string;
  @ApiProperty() @IsUUID() vehicleTypeId: string;
  @ApiPropertyOptional({ description: 'Also count own-fleet internal rates (default off)' })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  includeInternal?: boolean;
}

export enum VehicleSourceDto {
  OWN = 'OWN',
  OWNER = 'OWNER',
  BROKER = 'BROKER',
  BROKER_OWNER = 'BROKER_OWNER',
}

export class RateHistoryQueryDto extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() routeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() vehicleTypeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() vendorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() to?: string;
  @ApiPropertyOptional({ enum: VehicleSourceDto })
  @IsOptional()
  @IsEnum(VehicleSourceDto)
  sourceVehicle?: VehicleSourceDto;
  @ApiPropertyOptional({ description: 'Include own-fleet internal rates (default off)' })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  includeInternal?: boolean;
}
