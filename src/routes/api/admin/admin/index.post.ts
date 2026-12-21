import { hashPassword } from '@kcs-project/pack/libs/password-hash';
import { AdminModel } from '@kcs-project/pack/models/admin';
import type { Admin } from '@kcs-project/pack/models/admin';
import { strongPasswordSchema } from '@kcs-project/pack/schemas/password';
import type { ZodValidatorType } from '@kcs-project/pack/types';
import { uniqBy } from 'es-toolkit';

import { assertGrantableAdminRoles } from '@/libs/admin/permission';

export const jsonSchema = z.object({
    account: z.string().trim().min(1).max(64),
    email: z.blankToUndefined(z.email().trim().toLowerCase()),
    enabled: z.boolean(),
    password: strongPasswordSchema,
    roles: z.array(z.objectId()).transform((ids) => uniqBy(ids, (id) => id.toHexString())),
}) satisfies ZodValidatorType<Admin, 'isSuperAdmin'>;

export default defineRoute({ permission: adminPermissions.admin.account.create })(
    apiValidator('json', jsonSchema),
    async (ctx) => {
        const data = ctx.req.valid('json');
        await assertGrantableAdminRoles(ctx, data.roles);
        return ctx.createApiSuccessResponse(await AdminModel.create({
            ...data,
            password: await hashPassword(data.password),
        }));
    },
);
