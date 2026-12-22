import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { MembershipStatus, OrganizationRole } from "@prisma/client";
import { IsEmail, IsEnum, IsOptional, IsUUID } from "class-validator";

export class AddMemberDto {
  @ApiProperty({ format: "email" })
  @IsEmail()
  email!: string;

  @ApiProperty({ enum: OrganizationRole })
  @IsEnum(OrganizationRole)
  role!: OrganizationRole;

  @ApiPropertyOptional({ format: "uuid", nullable: true })
  @IsOptional()
  @IsUUID()
  departmentId?: string | null;
}

export class UpdateMembershipDto {
  @ApiPropertyOptional({ enum: OrganizationRole })
  @IsOptional()
  @IsEnum(OrganizationRole)
  role?: OrganizationRole;

  @ApiPropertyOptional({ enum: MembershipStatus })
  @IsOptional()
  @IsEnum(MembershipStatus)
  status?: MembershipStatus;

  @ApiPropertyOptional({ format: "uuid", nullable: true })
  @IsOptional()
  @IsUUID()
  departmentId?: string | null;
}

export class TransferOwnershipDto {
  @ApiPropertyOptional({ format: "uuid" })
  @IsUUID()
  newOwnerMembershipId!: string;
}
