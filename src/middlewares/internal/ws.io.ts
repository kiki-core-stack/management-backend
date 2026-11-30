import { Buffer } from 'node:buffer';

import { timingSafeEqualStrings } from '@kikiutils/shared/crypto-hash';

const introspectionToken = getRequiredEnv('WS_IO_INTROSPECTION_TOKEN');
if (Buffer.byteLength(introspectionToken) < 32) {
    throw new TypeError('WS_IO_INTROSPECTION_TOKEN must contain at least 32 bytes');
}

useRouteMiddleware(
    '/api/internal/ws-io/*',
    async (ctx, _route, next) => {
        ctx.header('cache-control', 'no-store');
        if (!timingSafeEqualStrings(ctx.req.header('x-ws-io-introspection-token') ?? '', introspectionToken)) {
            throwApiError(apiErrors.common.unauthorized);
        }

        await next();
    },
);
