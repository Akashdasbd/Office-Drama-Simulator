import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { OrganizationMembership } from "@prisma/client";
import { Type } from "class-transformer";
import { IsInt, IsOptional, IsString, Max, Min } from "class-validator";
import { CurrentMembership, CurrentUser } from "../../common/auth/current-user.decorator";
import type { AuthUser } from "../../common/auth/authenticated-request";
import { JwtAuthGuard } from "../../common/auth/jwt-auth.guard";
import { OrganizationMembershipGuard } from "../../common/auth/organization-membership.guard";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/permissions";
import { CreateOrganizationDto, UpdateOrganizationDto } from "./organizations.dto";
import { OrganizationsService } from "./organizations.service";

class ListOrganizationsQueryDto {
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
}

@ApiTags("organizations")
@Controller("organizations")
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create an organization and its owner membership" })
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateOrganizationDto) {
    return this.organizations.create(user.id, dto);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "List organizations accessible to the authenticated user" })
  async list(@CurrentUser() user: AuthUser, @Query() query: ListOrganizationsQueryDto) {
    return this.organizations.listForUser(user.id, {
      page: query.page,
      pageSize: query.pageSize,
      search: query.search?.trim(),
    });
  }

  @Get(":id")
  @UseGuards(JwtAuthGuard, OrganizationMembershipGuard, PermissionsGuard)
  @RequirePermissions("organization:read")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get an organization" })
  async get(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @CurrentMembership() membership: OrganizationMembership,
  ) {
    return this.organizations.get(organizationId, membership.role);
  }

  @Patch(":id")
  @UseGuards(JwtAuthGuard, OrganizationMembershipGuard, PermissionsGuard)
  @RequirePermissions("organization:update")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update an organization" })
  async update(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @CurrentUser() user: AuthUser,
    @CurrentMembership() membership: OrganizationMembership,
    @Body() dto: UpdateOrganizationDto,
  ) {
    return this.organizations.update(organizationId, { userId: user.id, membershipId: membership.id }, dto);
  }
}
