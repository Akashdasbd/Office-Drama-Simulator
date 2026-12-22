import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { NominationStatus } from "@prisma/client";
import { Type } from "class-transformer";
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from "class-validator";

export class CreateNominationDto {
  @ApiProperty({ format: "uuid" })
  @IsUUID()
  nomineeMembershipId!: string;

  @ApiProperty({ maxLength: 2000 })
  @IsString()
  @MinLength(2)
  @MaxLength(2000)
  reason!: string;
}

export class ModerateNominationDto {
  @ApiProperty({ enum: [NominationStatus.APPROVED, NominationStatus.REJECTED] })
  @IsEnum([NominationStatus.APPROVED, NominationStatus.REJECTED])
  decision!: NominationStatus;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class ListNominationsQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 20;

  @ApiPropertyOptional({ enum: NominationStatus })
  @IsOptional()
  @IsEnum(NominationStatus)
  status?: NominationStatus;
}
