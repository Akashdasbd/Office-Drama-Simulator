import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../prisma/prisma.service";

@ApiTags("health")
@Controller("health")
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: "Liveness check" })
  check(): { status: "ok"; service: string } {
    return { status: "ok", service: "office-drama-api" };
  }

  @Get("ready")
  @ApiOperation({ summary: "Readiness check" })
  async readiness(): Promise<{ status: "ok" | "degraded"; checks: { database: boolean } }> {
    const database = await this.prisma.isHealthy();
    return {
      status: database ? "ok" : "degraded",
      checks: { database },
    };
  }
}
