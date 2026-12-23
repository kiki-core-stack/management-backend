import type { AuthRouteMeta } from '@kcs-project/pack/hono-backend/types/auth';
import type { Arrayable } from 'type-fest';

import type { PermissionKey } from '@/constants/permissions';

declare module '@/core/types/route' {
    // Add per-route meta fields for defineRoute(meta); route middlewares read them via `route.meta`.
    // Required fields make the defineRoute argument required.
    interface RouteMeta extends AuthRouteMeta {
        /**
         * Permission required by the route (e.g. `adminPermissions.admin.account.create`), or `ignore` to skip the
         * check. The key must belong to the catalog of the principal type in the route path (`/api/<principal>/*`).
         *
         * An array requires any one of its keys: for a route whose exact permission depends on the request, list every
         * possible one here and have the handler call `assertPermission` with the one that applies.
         */
        permission: 'ignore' | Arrayable<PermissionKey>;
    }
}

export {};
