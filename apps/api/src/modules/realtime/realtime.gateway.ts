import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import { JwtService } from "@nestjs/jwt";
import type { Server, Socket } from "socket.io";
import { Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { MembershipStatus } from "@prisma/client";

interface SocketUser {
  userId: string;
}

@WebSocketGateway({
  namespace: "/",
  cors: { origin: "*", credentials: true },
})
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  private server!: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  afterInit(): void {
    this.logger.log("Realtime gateway initialized");
  }

  async handleConnection(client: Socket): Promise<void> {
    const token = this.extractToken(client);
    if (!token) {
      client.emit("error", { code: "UNAUTHENTICATED", message: "Missing access token" });
      client.disconnect();
      return;
    }

    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; type: string }>(token);
      if (payload.type !== "access") {
        throw new Error("Not an access token");
      }
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, status: true },
      });
      if (!user || user.status !== "ACTIVE") {
        throw new Error("No active user");
      }
      (client.data as SocketUser).userId = user.id;
      client.join(`user:${user.id}`);
    } catch {
      client.emit("error", { code: "UNAUTHENTICATED", message: "Invalid access token" });
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket): void {
    const user = client.data as SocketUser;
    if (user?.userId) {
      client.leave(`user:${user.userId}`);
    }
  }

  async joinOrganization(client: Socket, organizationId: string): Promise<void> {
    const user = client.data as SocketUser;
    if (!user?.userId) {
      client.emit("error", { code: "UNAUTHENTICATED", message: "Not authenticated" });
      return;
    }

    const membership = await this.prisma.organizationMembership.findFirst({
      where: { userId: user.userId, organizationId, status: MembershipStatus.ACTIVE },
      select: { id: true },
    });

    if (!membership) {
      client.emit("error", { code: "FORBIDDEN", message: "Not a member of this organization" });
      return;
    }

    client.join(`organization:${organizationId}`);
  }

  @SubscribeMessage("join-organization")
  async onJoinOrganization(
    client: Socket,
    payload: { organizationId: string },
  ): Promise<{ event: string; data: { joined: boolean; organizationId?: string; code?: string } }> {
    if (!payload?.organizationId) {
      return { event: "join-result", data: { joined: false, code: "ORGANIZATION_ID_REQUIRED" } };
    }
    await this.joinOrganization(client, payload.organizationId);
    const user = client.data as SocketUser;
    const isMember = user?.userId && client.rooms.has(`organization:${payload.organizationId}`);
    return {
      event: "join-result",
      data: isMember ? { joined: true, organizationId: payload.organizationId } : { joined: false, code: "FORBIDDEN" },
    };
  }

  emitToUser(userId: string, event: string, payload: unknown): void {
    this.server?.to(`user:${userId}`).emit(event, payload);
  }

  emitToOrganization(organizationId: string, event: string, payload: unknown): void {
    this.server?.to(`organization:${organizationId}`).emit(event, payload);
  }

  private extractToken(client: Socket): string | null {
    const handshakeToken = client.handshake?.auth?.token;
    if (typeof handshakeToken === "string" && handshakeToken.length > 0) {
      return handshakeToken;
    }
    const authorization = client.handshake?.headers?.authorization;
    if (typeof authorization === "string" && authorization.toLowerCase().startsWith("bearer ")) {
      return authorization.slice(7).trim();
    }
    const queryToken = client.handshake?.query?.token;
    return typeof queryToken === "string" && queryToken.length > 0 ? queryToken : null;
  }
}