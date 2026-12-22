export type OrganizationRole =
  | "SUPER_ADMIN"
  | "OWNER"
  | "ADMIN"
  | "MANAGER"
  | "EMPLOYEE";

export type MembershipStatus = "ACTIVE" | "INVITED" | "SUSPENDED" | "LEFT";

export type VotingRoundStatus =
  | "DRAFT"
  | "NOMINATIONS_OPEN"
  | "NOMINATIONS_CLOSED"
  | "VOTING_OPEN"
  | "VOTING_CLOSED"
  | "FINALIZED"
  | "CANCELLED";

export type NominationStatus = "PENDING" | "APPROVED" | "REJECTED" | "WITHDRAWN";

export interface ApiSuccessResponse<T> {
  data: T;
  meta?: {
    requestId?: string;
    page?: number;
    pageSize?: number;
    total?: number;
    totalPages?: number;
  };
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
    requestId?: string;
  };
}
