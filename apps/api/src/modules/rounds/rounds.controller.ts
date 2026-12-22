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
import { CurrentMembership, CurrentUser } from "../../common/auth/current-user.decorator";
import type { AuthUser } from "../../common/auth/authenticated-request";
import { JwtAuthGuard } from "../../common/auth/jwt-auth.guard";
import { OrganizationMembershipGuard } from "../../common/auth/organization-membership.guard";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/permissions";
import { CreateRoundDto, ListRoundsQueryDto, OpenRoundDto, UpdateRoundDto } from "./rounds.dto";
import { RoundsService } from "./rounds.service";

@ApiTags("rounds")
@ApiBearerAuth()
@Controller("organizations/:id/rounds")
@UseGuards(JwtAuthGuard, OrganizationMembershipGuard, PermissionsGuard)
export class RoundsController {
  constructor(private readonly rounds: RoundsService) {}

  @Get()
  @RequirePermissions("round:read")
  @ApiOperation({ summary: "List voting rounds" })
  async list(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Query() query: ListRoundsQueryDto,
  ) {
    return this.rounds.list(organizationId, {
      page: query.page,
      pageSize: query.pageSize,
      status: query.status,
    });
  }

  @Get(":roundId")
  @RequirePermissions("round:read")
  @ApiOperation({ summary: "Get a voting round" })
  async get(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Param("roundId", new ParseUUIDPipe()) roundId: string,
  ) {
    return this.rounds.get(organizationId, roundId);
  }

  @Post()
  @RequirePermissions("round:write")
  @ApiOperation({ summary: "Create a voting round in DRAFT" })
  async create(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @CurrentMembership() membership: OrganizationMembership,
    @Body() dto: CreateRoundDto,
  ) {
    return this.rounds.create(organizationId, membership.id, {
      awardId: dto.awardId,
      title: dto.title,
      description: dto.description,
      startsAt: new Date(dto.startsAt),
      endsAt: new Date(dto.endsAt),
      nominationsStartAt: dto.nominationsStartAt ? new Date(dto.nominationsStartAt) : null,
      nominationsEndAt: dto.nominationsEndAt ? new Date(dto.nominationsEndAt) : null,
    });
  }

  @Patch(":roundId")
  @RequirePermissions("round:write")
  @ApiOperation({ summary: "Update a draft round" })
  async update(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Param("roundId", new ParseUUIDPipe()) roundId: string,
    @CurrentMembership() membership: OrganizationMembership,
    @Body() dto: UpdateRoundDto,
  ) {
    return this.rounds.update(organizationId, roundId, membership.id, dto);
  }

  @Post(":roundId/open")
  @RequirePermissions("round:write")
  @ApiOperation({ summary: "Open nominations or voting for a round" })
  async open(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Param("roundId", new ParseUUIDPipe()) roundId: string,
    @CurrentUser() user: AuthUser,
    @CurrentMembership() membership: OrganizationMembership,
    @Body() dto: OpenRoundDto,
  ) {
    return this.rounds.open(organizationId, roundId, { userId: user.id, membershipId: membership.id }, dto.targetStatus);
  }

  @Post(":roundId/close")
  @RequirePermissions("round:write")
  @ApiOperation({ summary: "Close nominations or voting for a round" })
  async close(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Param("roundId", new ParseUUIDPipe()) roundId: string,
    @CurrentUser() user: AuthUser,
    @CurrentMembership() membership: OrganizationMembership,
  ) {
    return this.rounds.close(organizationId, roundId, { userId: user.id, membershipId: membership.id });
  }
}
