import { VotingRoundStatus } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";
import type { AuditService } from "../audit-logs/audit.service";
import type { OutboxService } from "../outbox/outbox.service";
import { RoundsService } from "./rounds.service";

function createRound(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "55555555-5555-4555-8555-555555555501",
    organizationId: "22222222-2222-4222-8222-222222222201",
    awardId: "44444444-4444-4444-8444-444444444401",
    title: "Meeting Survivor",
    description: null,
    status: VotingRoundStatus.DRAFT,
    nominationsStartAt: null,
    nominationsEndAt: null,
    startsAt: new Date(),
    endsAt: new Date(Date.now() + 86_400_000),
    closedAt: null,
    finalizedAt: null,
    finalizedById: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    _count: { nominations: 0, votes: 0 },
    ...overrides,
  };
}

function createService(round: ReturnType<typeof createRound>) {
  const update = jest.fn().mockImplementation(({ data }) => ({ ...round, ...data }));
  const prisma = {
    votingRound: {
      findFirst: jest.fn().mockResolvedValue(round),
      update,
    },
    $transaction: jest.fn().mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) => {
      return callback({ votingRound: { update } });
    }),
  } as unknown as PrismaService;
  const audit = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
  const outbox = { enqueue: jest.fn().mockResolvedValue(undefined) } as unknown as OutboxService;
  return { service: new RoundsService(prisma, audit, outbox), prisma, audit, outbox };
}

describe("RoundsService state machine", () => {
  it("opens nominations from a draft round", async () => {
    const { service, outbox } = createService(createRound());

    const result = await service.open(
      "22222222-2222-4222-8222-222222222201",
      "55555555-5555-4555-8555-555555555501",
      { userId: "user-1", membershipId: "member-1" },
      "NOMINATIONS_OPEN",
    );

    expect(result.status).toBe(VotingRoundStatus.NOMINATIONS_OPEN);
    expect(outbox.enqueue).toHaveBeenCalled();
  });

  it("rejects opening voting directly from draft", async () => {
    const { service } = createService(createRound());

    await expect(
      service.open(
        "22222222-2222-4222-8222-222222222201",
        "55555555-5555-4555-8555-555555555501",
        { userId: "user-1", membershipId: "member-1" },
        "VOTING_OPEN",
      ),
    ).rejects.toMatchObject({ code: "INVALID_ROUND_TRANSITION" });
  });

  it("rejects opening nominations before the nominations window", async () => {
    const { service } = createService(
      createRound({
        status: VotingRoundStatus.DRAFT,
        nominationsStartAt: new Date(Date.now() + 60_000),
      }),
    );

    await expect(
      service.open(
        "22222222-2222-4222-8222-222222222201",
        "55555555-5555-4555-8555-555555555501",
        { userId: "user-1", membershipId: "member-1" },
        "NOMINATIONS_OPEN",
      ),
    ).rejects.toMatchObject({ code: "ROUND_NOT_STARTED" });
  });

  it("closes a voting-open round to voting-closed", async () => {
    const { service, audit } = createService(createRound({ status: VotingRoundStatus.VOTING_OPEN }));

    const result = await service.close(
      "22222222-2222-4222-8222-222222222201",
      "55555555-5555-4555-8555-555555555501",
      { userId: "user-1", membershipId: "member-1" },
    );

    expect(result.status).toBe(VotingRoundStatus.VOTING_CLOSED);
    expect(result.closedAt).not.toBeNull();
    expect(audit.record).toHaveBeenCalled();
  });

  it("rejects closing an already finalized round", async () => {
    const { service } = createService(createRound({ status: VotingRoundStatus.FINALIZED }));

    await expect(
      service.close(
        "22222222-2222-4222-8222-222222222201",
        "55555555-5555-4555-8555-555555555501",
        { userId: "user-1", membershipId: "member-1" },
      ),
    ).rejects.toMatchObject({ code: "INVALID_ROUND_TRANSITION" });
  });

  it("does not allow editing a non-draft round", async () => {
    const { service } = createService(createRound({ status: VotingRoundStatus.VOTING_OPEN }));

    await expect(
      service.update(
        "22222222-2222-4222-8222-222222222201",
        "55555555-5555-4555-8555-555555555501",
        "member-1",
        { title: "Renamed" },
      ),
    ).rejects.toMatchObject({ code: "ROUND_NOT_EDITABLE" });
  });
});
