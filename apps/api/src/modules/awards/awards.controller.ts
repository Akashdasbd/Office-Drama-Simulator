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
import { IsBoolean, IsInt, IsOptional, IsString, Max, Min } from "class-validator";
import { CurrentMembership } from "../../common/auth/current-user.decorator";
import { JwtAuthGuard } from "../../common/auth/jwt-auth.guard";
import { OrganizationMembershipGuard } from "../../common/auth/organization-membership.guard";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/permissions";
import { CreateAwardDto, UpdateAwardDto } from "./awards.dto";
import { AwardsService } from "./awards.service";

class ListAwardsQueryDto {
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
  @Type(() => Boolean)
  @IsBoolean()
  activeOnly?: boolean;
}

@ApiTags("awards")
@ApiBearerAuth()
@Controller("organizations/:id/awards")
@UseGuards(JwtAuthGuard, OrganizationMembershipGuard, PermissionsGuard)
export class AwardsController {
  constructor(private readonly awards: AwardsService) {}

  @Get()
  @RequirePermissions("award:read")
  @ApiOperation({ summary: "List awards" })
  async list(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Query() query: ListAwardsQueryDto,
  ) {
    return this.awards.list(organizationId, {
      page: query.page,
      pageSize: query.pageSize,
      search: query.search?.trim(),
      activeOnly: query.activeOnly,
    });
  }

  @Get(":awardId")
  @RequirePermissions("award:read")
  @ApiOperation({ summary: "Get an award" })
  async get(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Param("awardId", new ParseUUIDPipe()) awardId: string,
  ) {
    return this.awards.get(organizationId, awardId);
  }

  @Post()
  @RequirePermissions("award:write")
  @ApiOperation({ summary: "Create an award" })
  async create(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @CurrentMembership() membership: OrganizationMembership,
    @Body() dto: CreateAwardDto,
  ) {
    return this.awards.create(organizationId, membership.id, dto);
  }

  @Patch(":awardId")
  @RequirePermissions("award:write")
  @ApiOperation({ summary: "Update an award" })
  async update(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Param("awardId", new ParseUUIDPipe()) awardId: string,
    @CurrentMembership() membership: OrganizationMembership,
    @Body() dto: UpdateAwardDto,
  ) {
    return this.awards.update(organizationId, awardId, membership.id, dto);
  }
}
