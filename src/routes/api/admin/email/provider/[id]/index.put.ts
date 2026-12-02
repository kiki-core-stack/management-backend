import { buildProviderCacheKey } from '@kcs-project/pack/libs/provider';
import { EmailProviderModel } from '@kcs-project/pack/models/email/provider';
import { emailProviderConfigVariants } from '@kcs-project/pack/schemas/email';

import { jsonSchemaShape } from '../index.post';

export default defineRoute({ permission: adminPermissions.email.provider.update })(
    apiValidator(
        'json',
        emailProviderConfigVariants.inputSchema({
            ...jsonSchemaShape,
            ...notModifiedInputShape,
        }),
    ),
    async (ctx) => {
        const emailProvider = await EmailProviderModel.findByRouteIdOrThrowNotFoundError(ctx);
        const { updatedAt, ...data } = ctx.req.valid('json');
        if (data.code !== emailProvider.code) {
            throwFieldValidationError(['code'], appLocaleCatalogs, (messages) => messages.validation.provider.codeImmutable);
        }

        const cacheKey = buildProviderCacheKey(data);
        // The duplicate is the whole code/proxy/config combination, so it is not reported on a single field.
        const duplicateProvider = await EmailProviderModel.exists({
            _id: { $ne: emailProvider._id },
            cacheKey,
        });

        if (duplicateProvider) throwApiError(apiErrors.provider.duplicateConfig);

        await emailProvider.assertUpdateIfUnmodified(
            updatedAt,
            buildUpdateQuery(
                {
                    ...data,
                    cacheKey,
                    editedByAdmin: ctx.adminId,
                },
                ['apiProxyUrl'],
            ),
        );

        return ctx.createApiSuccessResponse();
    },
);
