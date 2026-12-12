import { revokeAllAuthSessionsAround } from '@kcs-project/pack/libs/auth/session';

import { adminAuthRealm } from '@/constants/admin/auth';
import { findManageableAdminOrThrow } from '@/libs/admin/auth';
import { clearAdminPermissionCache } from '@/libs/admin/permission';

import { jsonSchema } from '../index.post';

export default defineRoute({ permission: adminPermissions.admin.account.update })(
    apiValidator('json', jsonSchema.omit({ password: true }).extend(notModifiedInputShape)),
    async (ctx) => {
        const admin = await findManageableAdminOrThrow(ctx);

        const { updatedAt, ...data } = ctx.req.valid('json');
        if (!data.enabled && admin._id.equals(ctx.adminId)) {
            throwFieldValidationError(['enabled'], appLocaleCatalogs, (messages) => messages.validation.admin.cannotDisableSelf);
        }

        const updateQuery = buildUpdateQuery(data, ['email']);

        const adminId = admin._id.toHexString();
        const update = async () => await admin.assertUpdateIfUnmodified(updatedAt, updateQuery);
        // Disabling the account revokes all of its sessions, before and after the write.
        if (!updateQuery.$set.enabled) await revokeAllAuthSessionsAround(adminAuthRealm, adminId, update);
        else await update();

        if (!isEqual(admin.roles.toSorted(), updateQuery.$set.roles?.toSorted())) {
            await clearAdminPermissionCache(adminId).catch(logger.error);
        }

        return ctx.createApiSuccessResponse();
    },
);
