import { revokeAllAuthSessions } from '@kcs-project/pack/libs/auth/session';

import { adminAuthRealm } from '@/constants/admin/auth';
import { findManageableAdminOrThrow } from '@/libs/admin/auth';
import {
    assertGrantableAdminRoles,
    clearAdminPermissionCache,
} from '@/libs/admin/permission';

import { jsonSchema } from '../index.post';

export default defineRoute({ permission: adminPermissions.admin.account.update })(
    apiValidator('json', jsonSchema.omit({ password: true }).extend(notModifiedInputShape)),
    async (ctx) => {
        const admin = await findManageableAdminOrThrow(ctx);

        const { updatedAt, ...data } = ctx.req.valid('json');
        await assertGrantableAdminRoles(ctx, data.roles);
        if (!data.enabled && admin._id.equals(ctx.adminId)) {
            throwFieldValidationError(['enabled'], appLocaleCatalogs, (messages) => messages.validation.admin.cannotDisableSelf);
        }

        const updateQuery = buildUpdateQuery(data, ['email']);

        const adminId = admin._id.toHexString();
        await admin.assertUpdateIfUnmodified(updatedAt, updateQuery);
        if (!updateQuery.$set.enabled) await revokeAllAuthSessions(adminAuthRealm, adminId);

        if (!isEqual(admin.roles.toSorted(), updateQuery.$set.roles?.toSorted())) {
            await clearAdminPermissionCache(adminId).catch(logger.error);
        }

        return ctx.createApiSuccessResponse();
    },
);
