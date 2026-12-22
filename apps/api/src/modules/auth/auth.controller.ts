import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import type { AuthUser, AuthenticatedRequest } from "../../common/auth/authenticated-request";
import { JwtAuthGuard } from "../../common/auth/jwt-auth.guard";
import { RateLimit } from "../../common/http/rate-limit.decorator";
import { parseDurationToMs, randomToken } from "../../common/security/crypto.util";
import { AuthService, type SessionMetadata } from "./auth.service";
import { cookieOptions, type AuthConfig } from "./auth.config";
import { ForgotPasswordDto, LoginDto, RegisterDto, ResetPasswordDto, VerifyEmailDto } from "./auth.dto";

const MAX_SESSION_AGE_MS = 7 * 24 * 60 * 60 * 1000;

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  private readonly authConfig: AuthConfig;

  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {
    this.authConfig = {
      accessSecret: this.config.get<string>("JWT_ACCESS_SECRET", ""),
      accessTtl: this.config.get<string>("JWT_ACCESS_TTL", "15m"),
      refreshTtl: this.config.get<string>("JWT_REFRESH_TTL", "7d"),
      cookieDomain: this.config.get<string>("COOKIE_DOMAIN", "localhost"),
      cookieSecure: this.config.get<boolean>("COOKIE_SECURE", false),
      cookieSameSite: this.config.get<"lax" | "strict" | "none">("COOKIE_SAME_SITE", "lax"),
      verificationTtlMs: 24 * 60 * 60 * 1000,
      resetTtlMs: 60 * 60 * 1000,
    };
  }

  @Post("register")
  @RateLimit({ name: "auth:register", limit: 5, windowSeconds: 60 })
  @ApiOperation({ summary: "Register a new user" })
  async register(
    @Body() dto: RegisterDto,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.register(dto, this.sessionMetadata(request));
    this.setAuthCookies(response, result.refreshToken, result.refreshExpiresAt);
    return {
      user: result.user,
      memberships: result.memberships,
      accessToken: result.accessToken,
    };
  }

  @Post("login")
  @RateLimit({ name: "auth:login", limit: 10, windowSeconds: 60 })
  @ApiOperation({ summary: "Log in with email and password" })
  async login(
    @Body() dto: LoginDto,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.login(dto, this.sessionMetadata(request));
    this.setAuthCookies(response, result.refreshToken, result.refreshExpiresAt);
    return {
      user: result.user,
      memberships: result.memberships,
      accessToken: result.accessToken,
    };
  }

  @Post("refresh")
  @RateLimit({ name: "auth:refresh", limit: 30, windowSeconds: 60 })
  @ApiCookieAuth("refresh_token")
  @ApiOperation({ summary: "Rotate the refresh token and issue a new access token" })
  async refresh(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const refreshToken = request.cookies?.refresh_token as string | undefined;
    const result = await this.authService.refresh(refreshToken, this.sessionMetadata(request));
    this.setAuthCookies(response, result.refreshToken, result.refreshExpiresAt);
    return {
      user: result.user,
      memberships: result.memberships,
      accessToken: result.accessToken,
    };
  }

  @Post("logout")
  @ApiCookieAuth("refresh_token")
  @ApiOperation({ summary: "Revoke the current refresh session and clear cookies" })
  async logout(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const refreshToken = request.cookies?.refresh_token as string | undefined;
    await this.authService.logout(refreshToken);
    this.clearAuthCookies(response);
  }

  @Get("me")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Return the current user and active organization memberships" })
  async me(@CurrentUser() user: AuthUser) {
    return this.authService.me(user.id);
  }

  @Post("verify-email")
  @RateLimit({ name: "auth:verify-email", limit: 20, windowSeconds: 60 })
  @ApiOperation({ summary: "Verify an email address" })
  async verifyEmail(@Body() dto: VerifyEmailDto): Promise<{ verified: true }> {
    await this.authService.verifyEmail(dto.token);
    return { verified: true };
  }

  @Post("resend-verification")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @RateLimit({ name: "auth:resend-verification", limit: 3, windowSeconds: 60 })
  @ApiOperation({ summary: "Resend the verification email" })
  async resendVerification(@CurrentUser() user: AuthUser): Promise<{ sent: true }> {
    await this.authService.resendVerification(user.id);
    return { sent: true };
  }

  @Post("forgot-password")
  @RateLimit({ name: "auth:forgot-password", limit: 5, windowSeconds: 60 })
  @ApiOperation({ summary: "Request a password reset email" })
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<{ sent: true }> {
    await this.authService.forgotPassword(dto.email);
    return { sent: true };
  }

  @Post("reset-password")
  @RateLimit({ name: "auth:reset-password", limit: 5, windowSeconds: 60 })
  @ApiOperation({ summary: "Reset a password with a single-use token" })
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<{ reset: true }> {
    await this.authService.resetPassword(dto.token, dto.newPassword);
    return { reset: true };
  }

  private sessionMetadata(request: AuthenticatedRequest): SessionMetadata {
    const userAgent = request.headers["user-agent"];
    return {
      userAgent: typeof userAgent === "string" ? userAgent.slice(0, 500) : null,
      ipAddress: request.ip ?? null,
    };
  }

  private setAuthCookies(response: Response, refreshToken: string, refreshExpiresAt: Date): void {
    const refreshMaxAge = Math.max(0, refreshExpiresAt.getTime() - Date.now());
    const sessionMaxAge = Math.min(this.refreshTtlMs(), MAX_SESSION_AGE_MS);
    const csrfToken = randomToken(24);

    response.cookie("refresh_token", refreshToken, cookieOptions(this.authConfig, refreshMaxAge, true));
    response.cookie("csrf_token", csrfToken, cookieOptions(this.authConfig, sessionMaxAge, false));
  }

  private clearAuthCookies(response: Response): void {
    response.clearCookie("refresh_token", cookieOptions(this.authConfig, 0, true));
    response.clearCookie("csrf_token", cookieOptions(this.authConfig, 0, false));
  }

  private refreshTtlMs(): number {
    try {
      return parseDurationToMs(this.authConfig.refreshTtl);
    } catch {
      return MAX_SESSION_AGE_MS;
    }
  }
}
