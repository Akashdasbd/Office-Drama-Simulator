import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { IsHexColor, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class CreateDepartmentDto {
  @ApiProperty({ minLength: 2, maxLength: 100 })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ example: "#7c3aed" })
  @IsOptional()
  @IsHexColor()
  color?: string;
}

export class UpdateDepartmentDto extends PartialType(CreateDepartmentDto) {}
