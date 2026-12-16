// Control the middleware registration condition and order here.
//
// - honoApp.use(): app-level middlewares; run for every request, including 404.
// - useRouteMiddleware(pattern, handler): route-level middlewares; run only for matched file routes and receive the
//   route meta. They must be registered here, before routes are loaded.

// First, so every response, including errors and 404, is localized.
await import('./core/locale-detector');
await import('./core/request-id');
if (process.env.NODE_ENV === 'development') await import('./core/logger');

await import('./security/ip-access-policy');

await import('./context/cookie-session');

await import('./admin');
await import('./admin/permission');

await import('./internal/ws.io');
