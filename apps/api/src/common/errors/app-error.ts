export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ConflictError extends AppError {
  constructor(code: string, message: string, details?: unknown) {
    super(code, message, 409, details);
  }
}

export class NotFoundError extends AppError {
  constructor(code: string, message: string, details?: unknown) {
    super(code, message, 404, details);
  }
}

export class ForbiddenError extends AppError {
  constructor(code = "FORBIDDEN", message = "You do not have permission to perform this action") {
    super(code, message, 403);
  }
}

export class UnauthorizedError extends AppError {
  constructor(code = "UNAUTHENTICATED", message = "Authentication is required") {
    super(code, message, 401);
  }
}

export class ValidationDomainError extends AppError {
  constructor(code: string, message: string, details?: unknown) {
    super(code, message, 400, details);
  }
}
