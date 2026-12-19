import { AdminModel } from '@kcs-project/pack/models/admin';

import { findManageableAdminRoleOrThrow } from '@/libs/admin/permission';

export default defineRoute({ permission: adminPermissions.admin.role.delete })(async (ctx) => {
    const adminRole = await findManageableAdminRoleOrThrow(ctx);
    if (await AdminModel.exists({ roles: adminRole._id })) throwApiError(apiErrors.common.conflict);
    await adminRole.deleteOne();
    return ctx.createApiSuccessResponse();
});
