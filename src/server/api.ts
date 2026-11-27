import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import mongoose from "mongoose";
import { AppError, badRequest } from "./errors";
import { connectDB } from "./db";

export type RouteContext<P extends Record<string, string> = Record<string, string>> = { params: Promise<P> };

type Handler<P extends Record<string, string>> = (req: NextRequest, ctx: RouteContext<P>) => Promise<unknown>;

/**
 * Wraps a route handler: connects the DB, serialises the result as JSON and maps
 * validation / domain errors to consistent HTTP responses.
 */
export function route<P extends Record<string, string> = Record<string, string>>(handler: Handler<P>) {
  return async (req: NextRequest, ctx: RouteContext<P>) => {
    try {
      await connectDB();
      const result = await handler(req, ctx);
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true });
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export function errorResponse(err: unknown) {
  if (err instanceof AppError) {
    return NextResponse.json({ error: { code: err.code, message: err.message, details: err.details } }, { status: err.status });
  }
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: first ? `${first.path.join(".") || "input"}: ${first.message}` : "Invalid input",
          details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        },
      },
      { status: 400 },
    );
  }
  if (err instanceof mongoose.Error.CastError) {
    return NextResponse.json({ error: { code: "BAD_REQUEST", message: "Invalid identifier." } }, { status: 400 });
  }
  if (typeof err === "object" && err && "code" in err && (err as { code: unknown }).code === 11000) {
    return NextResponse.json({ error: { code: "DUPLICATE", message: "A record with this name already exists." } }, { status: 409 });
  }
  console.error("[api] unhandled error", err);
  return NextResponse.json({ error: { code: "INTERNAL", message: "Something went wrong. Please try again." } }, { status: 500 });
}

export async function parseBody<T extends ZodType>(req: NextRequest, schema: T) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw badRequest("Request body must be valid JSON.");
  }
  return schema.parse(json) as import("zod").output<T>;
}

export function clientIp(req: NextRequest) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}
