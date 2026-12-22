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
import type { OrganizationMembership } from "@prisma/client";
import { Type } from "class-transformer";
import { IsInt, IsOptional, IsString, Max, Min } from "class-validator";
import { CurrentMembership } from "../../common/auth/current-user.decorator";
import { JwtAuthGuard } from "../../common/auth/jwt-auth.guard";
import { OrganizationMembershipGuard } from "../../common/auth/organization-membership.guard";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/permissions";
import { CreateDepartmentDto, UpdateDepartmentDto } from "./departments.dto";
import { DepartmentsService } from "./departments.service";

class ListDepartmentsQueryDto {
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

@ApiTags("departments")
@ApiBearerAuth()
@Controller("organizations/:id/departments")
@UseGuards(JwtAuthGuard, OrganizationMembershipGuard, PermissionsGuard)
export class DepartmentsController {
  constructor(private readonly departments: DepartmentsService) {}

  @Get()
  @RequirePermissions("department:read")
  @ApiOperation({ summary: "List departments" })
  async list(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Query() query: ListDepartmentsQueryDto,
  ) {
    return this.departments.list(organizationId, {
      page: query.page,
      pageSize: query.pageSize,
      search: query.search?.trim(),
    });
  }

  @Post()
  @RequirePermissions("department:write")
  @ApiOperation({ summary: "Create a department" })
  async create(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @CurrentMembership() membership: OrganizationMembership,
    @Body() dto: CreateDepartmentDto,
  ) {
    return this.departments.create(organizationId, membership.id, dto);
  }

  @Patch(":departmentId")
  @RequirePermissions("department:write")
  @ApiOperation({ summary: "Update a department" })
  async update(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Param("departmentId", new ParseUUIDPipe()) departmentId: string,
    @CurrentMembership() membership: OrganizationMembership,
    @Body() dto: UpdateDepartmentDto,
  ) {
    return this.departments.update(organizationId, departmentId, membership.id, dto);
  }

  @Delete(":departmentId")
  @RequirePermissions("department:write")
  @ApiOperation({ summary: "Delete a department and unassign its members" })
  async remove(
    @Param("id", new ParseUUIDPipe()) organizationId: string,
    @Param("departmentId", new ParseUUIDPipe()) departmentId: string,
    @CurrentMembership() membership: OrganizationMembership,
  ): Promise<void> {
    await this.departments.remove(organizationId, departmentId, membership.id);
  }
}
