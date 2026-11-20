import type { Instrumentation } from "next";

/**
 * Server error reporting hook. Every unhandled error in a page, route handler or
 * server action is written as ONE structured JSON line, which Vercel keeps in
 * Runtime Logs and can forward to a log drain or an alerting tool.
 *
 * Deliberately dependency-free. To add Sentry later, install @sentry/nextjs and
 * call Sentry.captureRequestError(err, request, context) from here (see
 * docs/deployment.md, "Error monitoring").
 *
 * Only the error digest, message, route and request path are logged: never
 * headers, cookies or bodies, which can hold session tokens or student data.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  const error = err as { digest?: string; message?: string; name?: string };
  console.error(
    JSON.stringify({
      level: "error",
      event: "request_error",
      time: new Date().toISOString(),
      name: error.name,
      message: error.message,
      digest: error.digest,
      path: request.path,
      method: request.method,
      routePath: context.routePath,
      routeType: context.routeType,
      renderSource: context.renderSource,
      commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7),
    }),
  );
};
