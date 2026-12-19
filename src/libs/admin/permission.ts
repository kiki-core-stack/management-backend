import { hasAllPermissions } from '@kcs-project/pack/libs/permission';
import { VersionedCache } from '@kcs-project/pack/libs/redis/versioned-cache';
import { AdminModel } from '@kcs-project/pack/models/admin';
import { AdminRoleModel } from '@kcs-project/pack/models/admin/role';
import type { AdminRoleDocument } from '@kcs-project/pack/models/admin/role';
import type { PrincipalPermissions } from '@kcs-project/pack/types/permission';
import type { Context } from 'hono';
import type { Types } from 'mongoose';

// Constants/Variables
const adminPermissionCache = new VersionedCache({
    key: (adminId: string | Types.ObjectId) => adminId.toString(),
    load: getUncachedAdminPermission,
    name: 'admin:permission',
    redisTtlSeconds: 60,
});

// Functions
export async function assertGrantableAdminPermissions(ctx: Context, keys: readonly string[]) {
    if (!hasAllPermissions(await getAdminPermission(ctx.adminId!), keys)) {
        throwFieldValidationError(['permissions'], appLocaleCatalogs, (messages) => messages.validation.admin.permissionNotGrantable);
    }
}

/**
 * Also rejects nonexistent roles; the ids must be deduplicated.
 */
export async function assertGrantableAdminRoles(ctx: Context, roleIds: readonly Types.ObjectId[]) {
    const roles = await AdminRoleModel.find({ _id: { $in: roleIds } }).select([
        '-_id',
        'permissions',
    ]);

    if (roles.length !== roleIds.length) {
        throwFieldValidationError(['roles'], appLocaleCatalogs, (messages) => messages.validation.admin.roleNotFound);
    }

    if (!hasAllPermissions(await getAdminPermission(ctx.adminId!), roles.flatMap((role) => role.permissions))) {
        throwFieldValidationError(['roles'], appLocaleCatalogs, (messages) => messages.validation.admin.roleNotGrantable);
    }
}

export async function canManageAdmins(permission: PrincipalPermissions, targetIds: readonly Types.ObjectId[]) {
    if (permission.unrestricted) return true;
    const targetPermissions = await Promise.all(targetIds.map(async (targetId) => await getAdminPermission(targetId)));
    return !targetPermissions.some((target) => target.unrestricted)
      && hasAllPermissions(permission, targetPermissions.flatMap((target) => target.permissions));
}

export async function clearAdminPermissionCache(adminId: string | Types.ObjectId) {
    await adminPermissionCache.invalidate(adminId);
}

export async function clearAllAdminPermissionCache() {
    await adminPermissionCache.invalidateAll();
}

/**
 * Every admin holding the role must be manageable too, so a shared role cannot change admins above the current one,
 * even by only removing permissions.
 */
export async function findManageableAdminRoleOrThrow(ctx: Context) {
    const adminRole = await AdminRoleModel.findByRouteIdOrThrowNotFoundError(ctx);
    const permission = await getAdminPermission(ctx.adminId!);
    if (permission.unrestricted) return adminRole;
    if (!hasAllPermissions(permission, adminRole.permissions)) throwApiError(apiErrors.common.forbidden);
    const holders = await AdminModel.find({ roles: adminRole._id }).select('_id');
    if (!await canManageAdmins(permission, holders.map((admin) => admin._id))) throwApiError(apiErrors.common.forbidden);
    return adminRole;
}

export async function getAdminPermission(adminId: Types.ObjectId) {
    return await adminPermissionCache.get(adminId);
}

async function getUncachedAdminPermission(adminId: string | Types.ObjectId): Promise<PrincipalPermissions> {
    const admin = await AdminModel
        .findById(adminId)
        .select([
            '-_id',
            'isSuperAdmin',
            'roles',
        ]);

    if (!admin) throw new Error('Admin not found');
    if (admin.isSuperAdmin) {
        return {
            permissions: [],
            unrestricted: true,
        };
    }

    const populatedAdmin = await admin.populate<{ roles: AdminRoleDocument[] }>(
        'roles',
        [
            '-_id',
            'permissions',
        ],
    );

    return {
        permissions: [...new Set(populatedAdmin.roles.map((role) => role.permissions).flat())],
        unrestricted: false,
    };
}
