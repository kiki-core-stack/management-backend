import type { AuthRouteDefinition } from '@kcs-project/pack/hono-backend/types/auth';

import type { RouteMeta } from '@/core/types/route';

// Functions

/**
 * Serves an auth route of the pack, for whichever realm it belongs to.
 */
export function defineAuthRoute(route: AuthRouteDefinition, permission: RouteMeta['permission'] = 'ignore') {
    // The one-element tuple type selects the single-handler overload; every handler is still spread at runtime.
    const handlers = route.handlers as [AuthRouteDefinition['handlers'][number]];
    return defineRoute({
        ...route.meta,
        permission,
    })(...handlers);
}
