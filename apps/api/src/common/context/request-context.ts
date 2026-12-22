import { randomUUID } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";

export interface RequestContext {
  requestId: string;
  userId?: string;
  organizationId?: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

export function runWithRequestContext<T>(context: RequestContext, fn: () => T): T {
  return storage.run(context, fn);
}

export function getRequestContext(): RequestContext | undefined {
  return storage.getStore();
}

export function getRequestId(): string | undefined {
  return storage.getStore()?.requestId;
}

export function setRequestAuthContext(context: Partial<Pick<RequestContext, "userId" | "organizationId">>): void {
  const current = storage.getStore();
  if (!current) {
    return;
  }

  if (context.userId !== undefined) {
    current.userId = context.userId;
  }

  if (context.organizationId !== undefined) {
    current.organizationId = context.organizationId;
  }
}

export function createRequestId(): string {
  return randomUUID();
}
