import { BadRequestException, NotFoundException } from "@nestjs/common";
import type { ArgumentsHost } from "@nestjs/common";
import { ConflictError } from "../errors/app-error";
import { runWithRequestContext } from "../context/request-context";
import { ApiExceptionFilter } from "./api-exception.filter";
import type { AppLogger } from "../logging/logger.service";

function createHost(): { host: ArgumentsHost; json: jest.Mock; status: jest.Mock } {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({ getResponse: () => ({ status }) }),
  } as unknown as ArgumentsHost;

  return { host, json, status };
}

describe("ApiExceptionFilter", () => {
  const logger = { error: jest.fn() } as unknown as AppLogger;
  const filter = new ApiExceptionFilter(logger);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("maps domain conflicts to the stable error envelope", () => {
    const { host, status, json } = createHost();

    runWithRequestContext({ requestId: "req-1" }, () => {
      filter.catch(new ConflictError("ALREADY_VOTED", "You already voted in this round"), host);
    });

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith({
      error: {
        code: "ALREADY_VOTED",
        message: "You already voted in this round",
        details: undefined,
        requestId: "req-1",
      },
    });
  });

  it("maps validation exceptions and keeps details", () => {
    const { host, status, json } = createHost();

    runWithRequestContext({ requestId: "req-2" }, () => {
      filter.catch(new BadRequestException(["email must be an email"]), host);
    });

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: ["email must be an email"],
        requestId: "req-2",
      },
    });
  });

  it("does not expose internal error details", () => {
    const { host, status, json } = createHost();

    runWithRequestContext({ requestId: "req-3" }, () => {
      filter.catch(new Error("database password leaked"), host);
    });

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected error occurred",
        requestId: "req-3",
      },
    });
  });

  it("maps standard HTTP exceptions", () => {
    const { host, status, json } = createHost();

    runWithRequestContext({ requestId: "req-4" }, () => {
      filter.catch(new NotFoundException("Not here"), host);
    });

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({ code: "NOT_FOUND" }),
      }),
    );
  });
});
