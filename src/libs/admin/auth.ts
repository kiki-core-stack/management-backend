import type { AuthRouteDefinition } from '@kcs-project/pack/hono-backend/types/auth';
import { AdminModel } from '@kcs-project/pack/models/admin';
import type { Context } from 'hono';

import type { RouteMeta } from '@/core/types/route';
import {
    canManageAdmins,
    getAdminPermission,
} from '@/libs/admin/permission';

// Functions
export function defineAdminAuthManagementRoute(route: AuthRouteDefinition) {
    return defineAdminAuthRoute(route, adminPermissions.admin.account.manageSecurity);
}

export function defineAdminAuthRoute(route: AuthRouteDefinition, permission: RouteMeta['permission'] = 'ignore') {
    // The one-element tuple type selects the single-handler overload; every handler is still spread at runtime.
    const handlers = route.handlers as [AuthRouteDefinition['handlers'][number]];
    return defineRoute({
        ...route.meta,
        permission,
    })(...handlers);
}

/**
 * Finds the admin of the route param `id` that the current admin may manage, their own included; super admins are not
 * found for restricted admins.
 */
export async function findManageableAdminOrThrow(ctx: Context) {
    const permission = await getAdminPermission(ctx.adminId!);
    if (permission.unrestricted) return await AdminModel.findByRouteIdOrThrowNotFoundError(ctx);
    const admin = await AdminModel.findByRouteIdOrThrowNotFoundError(ctx, { isSuperAdmin: false });
    if (!await canManageAdmins(permission, [admin._id])) {
        throwApiError(apiErrors.common.forbidden);
    }

    return admin;
}
