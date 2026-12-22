import { Controller, Get, Param, ParseUUIDPipe, Patch, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsBoolean, IsInt, IsOptional, Max, Min } from "class-validator";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import type { AuthUser } from "../../common/auth/authenticated-request";
import { JwtAuthGuard } from "../../common/auth/jwt-auth.guard";
import { NotificationsService } from "./notifications.service";

class ListNotificationsQueryDto {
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
  @Type(() => Boolean)
  @IsBoolean()
  unreadOnly?: boolean;
}

@ApiTags("notifications")
@ApiBearerAuth()
@Controller("notifications")
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: "List notifications for the authenticated user" })
  async list(@CurrentUser() user: AuthUser, @Query() query: ListNotificationsQueryDto) {
    return this.notifications.list(user.id, {
      page: query.page,
      pageSize: query.pageSize,
      unreadOnly: query.unreadOnly ?? false,
    });
  }

  @Get("counts")
  @ApiOperation({ summary: "Return unread and total notification counts" })
  async counts(@CurrentUser() user: AuthUser) {
    return this.notifications.counts(user.id);
  }

  @Patch(":id/read")
  @ApiOperation({ summary: "Mark a single notification as read" })
  async markRead(
    @CurrentUser() user: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<{ success: true }> {
    await this.notifications.markRead(user.id, id);
    return { success: true };
  }

  @Patch("read-all")
  @ApiOperation({ summary: "Mark all of the user's notifications as read" })
  async markAllRead(@CurrentUser() user: AuthUser): Promise<{ success: true }> {
    await this.notifications.markAllRead(user.id);
    return { success: true };
  }
}