import type { AuthRouteDefinition } from '@kcs-project/pack/hono-backend/types/auth';
import { AdminModel } from '@kcs-project/pack/models/admin';
import type { Context } from 'hono';

import {
    canManageAdmins,
    getAdminPermission,
} from '@/libs/admin/permission';
import { defineAuthRoute } from '@/libs/auth';

// Functions
export function defineManageAdminSecurityRoute(route: AuthRouteDefinition) {
    return defineAuthRoute(route, adminPermissions.admin.account.manageSecurity);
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
