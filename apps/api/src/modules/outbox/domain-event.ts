import type { Prisma } from "@prisma/client";

export const DOMAIN_EVENT_TYPES = [
  "nomination.created",
  "nomination.approved",
  "vote.cast",
  "voting.closed",
  "winner.announced",
  "leaderboard.updated",
  "notification.created",
] as const;

export type DomainEventType = (typeof DOMAIN_EVENT_TYPES)[number];

export interface DomainEventInput {
  organizationId?: string;
  aggregateType: string;
  aggregateId: string;
  eventType: DomainEventType;
  payload: Prisma.InputJsonValue;
  availableAt?: Date;
}
