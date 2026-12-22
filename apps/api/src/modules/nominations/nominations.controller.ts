import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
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
import { CreateNominationDto, ListNominationsQueryDto, ModerateNominationDto } from "./nominations.dto";
import { NominationsService } from "./nominations.service";

@ApiTags("nominations")
@ApiBearerAuth()
@Controller("organizations/:id/rounds/:roundId/nominations")
@UseGuards(JwtAuthGuard, OrganizationMembershipGuard, PermissionsGuard)
export class NominationsController {
  constructor(private readonly nominations: NominationsService) {}

  @Get()
  @RequirePermissions("nomination:read")
  @ApiOperation({ summary: "List nominations for a round" })
  async list(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Param("roundId", new ParseUUIDPipe()) roundId: string,
    @Query() query: ListNominationsQueryDto,
  ) {
    return this.nominations.list(organizationId, roundId, {
      page: query.page,
      pageSize: query.pageSize,
      status: query.status,
    });
  }

  @Post()
  @RequirePermissions("nomination:create")
  @ApiOperation({ summary: "Nominate an active member in an open nominations round" })
  async create(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Param("roundId", new ParseUUIDPipe()) roundId: string,
    @CurrentUser() user: AuthUser,
    @CurrentMembership() membership: OrganizationMembership,
    @Body() dto: CreateNominationDto,
  ) {
    return this.nominations.create(organizationId, roundId, { userId: user.id, membershipId: membership.id }, dto);
  }

  @Post(":nominationId/moderate")
  @RequirePermissions("nomination:moderate")
  @ApiOperation({ summary: "Approve or reject a pending nomination" })
  async moderate(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Param("roundId", new ParseUUIDPipe()) roundId: string,
    @Param("nominationId", new ParseUUIDPipe()) nominationId: string,
    @CurrentUser() user: AuthUser,
    @CurrentMembership() membership: OrganizationMembership,
    @Body() dto: ModerateNominationDto,
  ) {
    return this.nominations.moderate(
      organizationId,
      roundId,
      nominationId,
      { userId: user.id, membershipId: membership.id },
      { decision: dto.decision, note: dto.note },
    );
  }

  @Post(":nominationId/withdraw")
  @RequirePermissions("nomination:create")
  @ApiOperation({ summary: "Withdraw a pending nomination" })
  async withdraw(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Param("roundId", new ParseUUIDPipe()) roundId: string,
    @Param("nominationId", new ParseUUIDPipe()) nominationId: string,
    @CurrentMembership() membership: OrganizationMembership,
  ): Promise<{ withdrawn: true }> {
    await this.nominations.withdraw(organizationId, roundId, nominationId, membership.id);
    return { withdrawn: true };
  }
}
