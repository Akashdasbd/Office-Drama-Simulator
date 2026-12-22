import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { MembershipStatus, OrganizationRole } from "@prisma/client";
import type { OrganizationMembership } from "@prisma/client";
import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from "class-validator";
import { Type } from "class-transformer";
import { CurrentMembership } from "../../common/auth/current-user.decorator";
import { JwtAuthGuard } from "../../common/auth/jwt-auth.guard";
import { OrganizationMembershipGuard } from "../../common/auth/organization-membership.guard";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/permissions";
import { AddMemberDto, TransferOwnershipDto, UpdateMembershipDto } from "./memberships.dto";
import { MembershipsService } from "./memberships.service";

class ListMembersQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 20;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(OrganizationRole)
  role?: OrganizationRole;

  @IsOptional()
  @IsEnum(MembershipStatus)
  status?: MembershipStatus;
}

@ApiTags("memberships")
@ApiBearerAuth()
@Controller("organizations/:id/members")
@UseGuards(JwtAuthGuard, OrganizationMembershipGuard, PermissionsGuard)
export class MembershipsController {
  constructor(private readonly memberships: MembershipsService) {}

  @Get()
  @RequirePermissions("organization:read")
  @ApiOperation({ summary: "List organization members" })
  async list(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @CurrentMembership() membership: OrganizationMembership,
    @Query() query: ListMembersQueryDto,
  ) {
    return this.memberships.list(organizationId, membership.role, {
      page: query.page,
      pageSize: query.pageSize,
      search: query.search?.trim(),
      role: query.role,
      status: query.status,
    });
  }

  @Post()
  @RequirePermissions("organization:manage_members")
  @ApiOperation({ summary: "Add an existing user to the organization" })
  async add(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @CurrentMembership() membership: OrganizationMembership,
    @Body() dto: AddMemberDto,
  ) {
    return this.memberships.addByEmail(organizationId, membership.id, {
      email: dto.email,
      role: dto.role,
      departmentId: dto.departmentId ?? null,
    });
  }

  @Patch(":membershipId")
  @RequirePermissions("organization:manage_members")
  @ApiOperation({ summary: "Update a member's role, status, or department" })
  async update(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Param("membershipId", new ParseUUIDPipe()) membershipId: string,
    @CurrentMembership() membership: OrganizationMembership,
    @Body() dto: UpdateMembershipDto,
  ) {
    return this.memberships.update(
      organizationId,
      membershipId,
      { membershipId: membership.id, role: membership.role },
      dto,
    );
  }

  @Delete(":membershipId")
  @RequirePermissions("organization:manage_members")
  @ApiOperation({ summary: "Remove a member from the organization" })
  async remove(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Param("membershipId", new ParseUUIDPipe()) membershipId: string,
    @CurrentMembership() membership: OrganizationMembership,
  ): Promise<void> {
    await this.memberships.remove(organizationId, membershipId, {
      membershipId: membership.id,
      role: membership.role,
    });
  }

  @Post("transfer-ownership")
  @RequirePermissions("organization:transfer_ownership")
  @ApiOperation({ summary: "Transfer organization ownership to another active member" })
  async transferOwnership(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @CurrentMembership() membership: OrganizationMembership,
    @Body() dto: TransferOwnershipDto,
  ): Promise<{ transferred: true }> {
    await this.memberships.transferOwnership(organizationId, membership.id, dto.newOwnerMembershipId);
    return { transferred: true };
  }
}
