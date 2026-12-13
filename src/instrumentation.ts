import type { Instrumentation } from 'next';

/**
 * Every unhandled server error - a page that failed to render, a route
 * handler, a server action such as placing an order - reaches here once, and
 * is emailed (lib/monitoring/alert.ts). Next has already logged it and shown
 * the visitor the error page; this only makes sure someone hears about it.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { describeError, reportProblem } = await import('@/lib/monitoring/alert');
  const described = describeError(error);
  await reportProblem({
    kind: 'server-error',
    where: `${request.method} ${request.path.split('?')[0]}`,
    route: `${context.routeType} ${context.routePath}`,
    ...described,
  });
};
