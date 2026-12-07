import { ApiProperty } from '@nestjs/swagger';
import { Allow, IsObject, IsString, MaxLength, MinLength } from 'class-validator';
import { Trim } from '../../../common/validation/decorators';

export class SubmitChangeRequestDto {
  @ApiProperty({
    example: 'ROLE_PERMISSIONS',
    description:
      'ROLE_PERMISSIONS | ROLE_FIELD_GROUPS | SETTING | AI_SETTINGS | FUNNEL_TARGETS | ORG_STRUCTURE | ORG_LEVELS | EMPLOYEES (the last three: payload { op, id?, body })',
  })
  @IsString()
  @MaxLength(40)
  kind!: string;

  @ApiProperty({ description: 'Same body as the direct route, plus the target id / key' })
  @IsObject()
  @Allow()
  payload!: Record<string, unknown>;

  @ApiProperty({ description: 'Why the change is needed (shown to the approver)' })
  @Trim()
  @IsString()
  @MinLength(5)
  @MaxLength(300)
  reason!: string;
}
