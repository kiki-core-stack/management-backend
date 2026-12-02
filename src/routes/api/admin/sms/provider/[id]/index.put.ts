import { buildProviderCacheKey } from '@kcs-project/pack/libs/provider';
import { SmsProviderModel } from '@kcs-project/pack/models/sms/provider';
import { smsProviderConfigVariants } from '@kcs-project/pack/schemas/sms';

import { jsonSchemaShape } from '../index.post';

export default defineRoute({ permission: adminPermissions.sms.provider.update })(
    apiValidator(
        'json',
        smsProviderConfigVariants.inputSchema({
            ...jsonSchemaShape,
            ...notModifiedInputShape,
        }),
    ),
    async (ctx) => {
        const smsProvider = await SmsProviderModel.findByRouteIdOrThrowNotFoundError(ctx);
        const { updatedAt, ...data } = ctx.req.valid('json');
        if (data.code !== smsProvider.code) {
            throwFieldValidationError(['code'], appLocaleCatalogs, (messages) => messages.validation.provider.codeImmutable);
        }

        const cacheKey = buildProviderCacheKey(data);
        // The duplicate is the whole code/proxy/config combination, so it is not reported on a single field.
        const duplicateProvider = await SmsProviderModel.exists({
            _id: { $ne: smsProvider._id },
            cacheKey,
        });

        if (duplicateProvider) throwApiError(apiErrors.provider.duplicateConfig);

        const updateQuery = buildUpdateQuery(
            {
                ...data,
                cacheKey,
                editedByAdmin: ctx.adminId,
            },
            ['apiProxyUrl'],
        );

        // A different config or proxy may be a different account, so the stored balance no longer applies.
        if (cacheKey !== smsProvider.cacheKey) {
            Object.assign(
                updateQuery,
                {
                    $unset: {
                        ...updateQuery.$unset,
                        balance: true,
                    },
                },
            );
        }

        await smsProvider.assertUpdateIfUnmodified(updatedAt, updateQuery);

        return ctx.createApiSuccessResponse();
    },
);
