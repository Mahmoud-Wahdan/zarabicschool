export type LogLevel = "DEBUG" | "INFO" | "WARN" | "ERROR";

export type ErrorCategory =
  | "validation"
  | "authentication"
  | "authorization"
  | "database"
  | "external_service"
  | "timeout"
  | "conflict"
  | "unknown";

export type ServiceName = "paymob" | "whatsapp" | "storage" | "database";

export type LogEventInput = {
  level: LogLevel;
  event: string;
  requestId?: string;
  correlationId?: string;
  route?: string;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  status?: number;
  durationMs?: number;
  errorCode?: string;
  errorCategory?: ErrorCategory;
  authFailureCategory?: "unauthenticated" | "forbidden" | "must_change_password" | "origin_rejected" | "rate_limited";
  issues?: readonly { path: string; code: string }[];
  service?: ServiceName;
  serviceFailureCategory?: "timeout" | "upstream" | "not_configured" | "invalid_response" | "unknown";
  databaseErrorCategory?: "constraint" | "connection" | "transaction_conflict" | "unknown";
  retryAttempt?: number;
  workflowStage?: string;
  cause?: unknown;
};

const LOG_LEVELS = new Set<LogLevel>(["DEBUG", "INFO", "WARN", "ERROR"]);
const ERROR_CATEGORIES = new Set<ErrorCategory>([
  "validation",
  "authentication",
  "authorization",
  "database",
  "external_service",
  "timeout",
  "conflict",
  "unknown",
]);
const SERVICE_FAILURE_CATEGORIES = new Set<NonNullable<LogEventInput["serviceFailureCategory"]>>([
  "timeout",
  "upstream",
  "not_configured",
  "invalid_response",
  "unknown",
]);
const AUTH_FAILURE_CATEGORIES = new Set<NonNullable<LogEventInput["authFailureCategory"]>>([
  "unauthenticated",
  "forbidden",
  "must_change_password",
  "origin_rejected",
  "rate_limited",
]);
const DATABASE_ERROR_CATEGORIES = new Set<NonNullable<LogEventInput["databaseErrorCategory"]>>([
  "constraint",
  "connection",
  "transaction_conflict",
  "unknown",
]);
const METHODS = new Set<NonNullable<LogEventInput["method"]>>(["GET", "POST", "PUT", "PATCH", "DELETE"]);
const SERVICES = new Set<ServiceName>(["paymob", "whatsapp", "storage", "database"]);

function environment(): "production" | "preview" | "development" | "test" | "unknown" {
  const value = process.env.VERCEL_ENV ?? process.env.NODE_ENV;
  return value === "production" || value === "preview" || value === "development" || value === "test"
    ? value
    : "unknown";
}

function errorProperties(cause: unknown): { name?: string; code?: string } {
  if (!cause || typeof cause !== "object") return {};
  const error = cause as { name?: unknown; code?: unknown };
  return {
    ...(typeof error.name === "string" ? { name: error.name } : {}),
    ...(typeof error.code === "string" ? { code: error.code } : {}),
  };
}

function classifyError(cause: unknown): ErrorCategory {
  const { name, code } = errorProperties(cause);
  if (name === "ZodError") return "validation";
  if (name === "AbortError" || name === "TimeoutError") return "timeout";
  if (code === "P2034") return "conflict";
  if (code && /^P\d{4}$/.test(code)) return "database";
  if (code === "UPSTREAM_ERROR" || code === "NOT_CONFIGURED" || code === "INVALID_WEBHOOK") {
    return "external_service";
  }
  return "unknown";
}

function classifyServiceFailure(cause: unknown): NonNullable<LogEventInput["serviceFailureCategory"]> {
  const { name, code } = errorProperties(cause);
  if (name === "AbortError" || name === "TimeoutError") return "timeout";
  if (code === "NOT_CONFIGURED") return "not_configured";
  if (code === "UPSTREAM_ERROR") return "upstream";
  if (code === "INVALID_WEBHOOK") return "invalid_response";
  return "unknown";
}

function classifyDatabaseFailure(cause: unknown): NonNullable<LogEventInput["databaseErrorCategory"]> | undefined {
  const { code } = errorProperties(cause);
  if (!code || !/^P\d{4}$/.test(code)) return undefined;
  if (code === "P2034") return "transaction_conflict";
  if (code === "P2002" || code === "P2003" || code === "P2004" || code === "P2014") return "constraint";
  if (/^P10\d{2}$/.test(code)) return "connection";
  return "unknown";
}

function safeToken(value: string, pattern: RegExp, maxLength: number): string | undefined {
  return value.length <= maxLength && pattern.test(value) ? value : undefined;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function safeIssues(issues: LogEventInput["issues"]): { path: string; code: string }[] | undefined {
  if (!issues) return undefined;
  const safe = issues.slice(0, 20).flatMap(({ path, code }) => {
    const safePath = safeToken(path, /^[A-Za-z_][A-Za-z0-9_]*(?:\.(?:[A-Za-z_][A-Za-z0-9_]*|\d{1,3}))*$/, 160);
    const safeCode = safeToken(code, /^[a-z][a-z0-9_]{0,40}$/, 41);
    return safePath && safeCode ? [{ path: safePath, code: safeCode }] : [];
  });
  return safe;
}

export function serializeLogEvent<T extends LogEventInput>(
  input: T,
  timestamp = new Date(),
): string {
  const level = LOG_LEVELS.has(input.level) ? input.level : "ERROR";
  const event = safeToken(input.event, /^[a-z][a-z0-9_.-]*$/, 80) ?? "observability.invalid_event";
  const record: Record<string, unknown> = {
    timestamp: timestamp.toISOString(),
    environment: environment(),
    level,
    event,
  };

  if (input.requestId && isUuid(input.requestId)) record.requestId = input.requestId;
  if (input.correlationId && isUuid(input.correlationId)) record.correlationId = input.correlationId;
  if (input.route) {
    const route = safeToken(input.route, /^\/api(?:\/[A-Za-z0-9_:-]+)*$/, 160);
    if (route) record.route = route.replace(/\/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, "/:id");
  }
  if (input.method && METHODS.has(input.method)) record.method = input.method;
  if (Number.isInteger(input.status) && input.status! >= 100 && input.status! <= 599) record.status = input.status;
  if (Number.isFinite(input.durationMs) && input.durationMs! >= 0) record.durationMs = Math.floor(input.durationMs!);
  if (input.errorCode) {
    const errorCode = safeToken(input.errorCode, /^[A-Z][A-Z0-9_]{0,63}$/, 64);
    if (errorCode) record.errorCode = errorCode;
  }
  const errorCategory = input.errorCategory ?? (
    input.cause !== undefined ? classifyError(input.cause) : undefined
  );
  if (errorCategory && ERROR_CATEGORIES.has(errorCategory)) record.errorCategory = errorCategory;
  if (input.authFailureCategory && AUTH_FAILURE_CATEGORIES.has(input.authFailureCategory)) {
    record.authFailureCategory = input.authFailureCategory;
  }
  const issues = safeIssues(input.issues);
  if (issues) record.issues = issues;
  if (input.service && SERVICES.has(input.service)) record.service = input.service;
  const serviceFailureCategory = input.serviceFailureCategory
    ?? (input.service && input.cause !== undefined ? classifyServiceFailure(input.cause) : undefined);
  if (serviceFailureCategory && SERVICE_FAILURE_CATEGORIES.has(serviceFailureCategory)) {
    record.serviceFailureCategory = serviceFailureCategory;
  }
  const inferredDatabaseErrorCategory = classifyDatabaseFailure(input.cause);
  const databaseErrorCategory = input.databaseErrorCategory === "unknown"
    ? inferredDatabaseErrorCategory ?? "unknown"
    : input.databaseErrorCategory ?? inferredDatabaseErrorCategory;
  if (databaseErrorCategory && DATABASE_ERROR_CATEGORIES.has(databaseErrorCategory)) {
    record.databaseErrorCategory = databaseErrorCategory;
  }
  if (Number.isInteger(input.retryAttempt) && input.retryAttempt! >= 0 && input.retryAttempt! <= 10) {
    record.retryAttempt = input.retryAttempt;
  }
  if (input.workflowStage) {
    const workflowStage = safeToken(input.workflowStage, /^[a-z][a-z0-9_]*$/, 60);
    if (workflowStage) record.workflowStage = workflowStage;
  }
  return JSON.stringify(record);
}

export function logEvent<T extends LogEventInput>(input: T): void {
  const record = serializeLogEvent(input);
  const level = input.level.toLowerCase() as Lowercase<LogLevel>;
  console[level](record);
}
