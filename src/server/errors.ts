export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const unauthorized = (msg = "Please sign in to continue.") => new AppError(401, "UNAUTHORIZED", msg);
export const forbidden = (msg = "You do not have access to this resource.") => new AppError(403, "FORBIDDEN", msg);
export const notFound = (what = "Resource") => new AppError(404, "NOT_FOUND", `${what} not found.`);
export const badRequest = (msg: string, details?: unknown) => new AppError(400, "BAD_REQUEST", msg, details);
export const conflict = (msg: string, code = "CONFLICT", details?: unknown) => new AppError(409, code, msg, details);
export const unprocessable = (msg: string, code = "RULE_VIOLATION") => new AppError(422, code, msg);
export const tooManyRequests = (msg = "Too many requests — slow down.") => new AppError(429, "RATE_LIMITED", msg);
