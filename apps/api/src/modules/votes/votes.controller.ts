import { Body, Controller, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { OrganizationMembership } from "@prisma/client";
import { CurrentMembership, CurrentUser } from "../../common/auth/current-user.decorator";
import type { AuthUser } from "../../common/auth/authenticated-request";
import { JwtAuthGuard } from "../../common/auth/jwt-auth.guard";
import { OrganizationMembershipGuard } from "../../common/auth/organization-membership.guard";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/permissions";
import { CastVoteDto } from "./votes.dto";
import { VotesService } from "./votes.service";

@ApiTags("votes")
@ApiBearerAuth()
@Controller("organizations/:id/rounds/:roundId/vote")
@UseGuards(JwtAuthGuard, OrganizationMembershipGuard, PermissionsGuard)
export class VotesController {
  constructor(private readonly votes: VotesService) {}

  @Post()
  @RequirePermissions("vote:cast")
  @ApiOperation({ summary: "Cast a single vote in an open voting round" })
  async cast(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Param("roundId", new ParseUUIDPipe()) roundId: string,
    @CurrentUser() user: AuthUser,
    @CurrentMembership() membership: OrganizationMembership,
    @Body() dto: CastVoteDto,
  ) {
    return this.votes.cast(organizationId, roundId, { userId: user.id, membershipId: membership.id }, dto.nominationId);
  }
}
