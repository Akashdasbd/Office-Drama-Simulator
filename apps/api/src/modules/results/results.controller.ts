import { Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { OrganizationMembership } from "@prisma/client";
import { CurrentMembership, CurrentUser } from "../../common/auth/current-user.decorator";
import type { AuthUser } from "../../common/auth/authenticated-request";
import { JwtAuthGuard } from "../../common/auth/jwt-auth.guard";
import { OrganizationMembershipGuard } from "../../common/auth/organization-membership.guard";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/permissions";
import { LeaderboardQueryDto } from "./results.dto";
import { ResultsService } from "./results.service";

@ApiTags("results")
@ApiBearerAuth()
@Controller("organizations/:id")
@UseGuards(JwtAuthGuard, OrganizationMembershipGuard, PermissionsGuard)
export class ResultsController {
  constructor(private readonly results: ResultsService) {}

  @Get("leaderboard")
  @RequirePermissions("leaderboard:read")
  @ApiOperation({ summary: "Get the organization leaderboard" })
  async leaderboard(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Query() query: LeaderboardQueryDto,
  ) {
    return this.results.leaderboard(organizationId, {
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  @Get("rounds/:roundId/results")
  @RequirePermissions("result:read")
  @ApiOperation({ summary: "Get the finalized results for a round" })
  async resultsForRound(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Param("roundId", new ParseUUIDPipe()) roundId: string,
  ) {
    return this.results.resultsForRound(organizationId, roundId);
  }

  @Post("rounds/:roundId/finalize")
  @RequirePermissions("result:finalize")
  @ApiOperation({ summary: "Finalize a closed round and award points" })
  async finalizeRound(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Param("roundId", new ParseUUIDPipe()) roundId: string,
    @CurrentUser() user: AuthUser,
    @CurrentMembership() membership: OrganizationMembership,
  ) {
    return this.results.finalizeRound(organizationId, roundId, {
      userId: user.id,
      membershipId: membership.id,
    });
  }
}
