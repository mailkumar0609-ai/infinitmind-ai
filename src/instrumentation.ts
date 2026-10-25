import type { Instrumentation } from "next";

/**
 * Server error monitoring without an outside service: every error Next.js catches on the server is written to
 * app_errors (src/lib/errors.ts, migration 0024). The daily job emails the admins when errors spike.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { errorRow, logError } = await import("@/lib/errors");
  await logError(errorRow(err, request.path, request.method, context.routeType));
};
