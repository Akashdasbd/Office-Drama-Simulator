import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { UserStatus } from "@prisma/client";
import { UnauthorizedError } from "../errors/app-error";
import { setRequestAuthContext } from "../context/request-context";
import { PrismaService } from "../../modules/prisma/prisma.service";
import type { AccessTokenPayload, AuthenticatedRequest } from "./authenticated-request";

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.extractToken(request);

    if (!token) {
      throw new UnauthorizedError("UNAUTHENTICATED", "Missing access token");
    }

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
    } catch {
      throw new UnauthorizedError("INVALID_ACCESS_TOKEN", "Invalid or expired access token");
    }

    if (payload.type !== "access" || typeof payload.sub !== "string") {
      throw new UnauthorizedError("INVALID_ACCESS_TOKEN", "Invalid access token");
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, status: true },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedError("ACCOUNT_UNAVAILABLE", "This account is not active");
    }

    request.authUser = { id: user.id, email: user.email };
    setRequestAuthContext({ userId: user.id });
    return true;
  }

  private extractToken(request: AuthenticatedRequest): string | null {
    const header = request.headers.authorization;
    if (typeof header === "string" && header.toLowerCase().startsWith("bearer ")) {
      const token = header.slice(7).trim();
      return token.length > 0 ? token : null;
    }

    const cookieToken = request.cookies?.access_token;
    return typeof cookieToken === "string" && cookieToken.length > 0 ? cookieToken : null;
  }
}
