import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsDateString, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from "class-validator";
import { VotingRoundStatus } from "@prisma/client";

export class CreateRoundDto {
  @ApiProperty({ format: "uuid" })
  @IsUUID()
  awardId!: string;

  @ApiProperty({ minLength: 2, maxLength: 150 })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  title!: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiProperty({ format: "date-time" })
  @IsDateString()
  startsAt!: string;

  @ApiProperty({ format: "date-time" })
  @IsDateString()
  endsAt!: string;

  @ApiPropertyOptional({ format: "date-time" })
  @IsOptional()
  @IsDateString()
  nominationsStartAt?: string;

  @ApiPropertyOptional({ format: "date-time" })
  @IsOptional()
  @IsDateString()
  nominationsEndAt?: string;
}

export class UpdateRoundDto {
  @ApiPropertyOptional({ minLength: 2, maxLength: 150 })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  title?: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;
}

export class ListRoundsQueryDto {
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

  @ApiPropertyOptional({ enum: VotingRoundStatus })
  @IsOptional()
  @IsString()
  status?: VotingRoundStatus;
}

export class OpenRoundDto {
  @ApiProperty({ enum: ["NOMINATIONS_OPEN", "VOTING_OPEN"] })
  @IsString()
  targetStatus!: "NOMINATIONS_OPEN" | "VOTING_OPEN";
}
