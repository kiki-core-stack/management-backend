import { buildProviderCacheKey } from '@kcs-project/pack/libs/provider';
import { SmsProviderModel } from '@kcs-project/pack/models/sms/provider';
import type { SmsProvider } from '@kcs-project/pack/models/sms/provider';
import { smsProviderConfigVariants } from '@kcs-project/pack/schemas/sms';
import type { ZodValidatorType } from '@kcs-project/pack/types';

export const jsonSchemaShape = {
    apiProxyUrl: z.blankToUndefined(z.url().trim()),
    enabled: z.boolean(),
    name: z.string().trim().min(1).max(64),
    priority: z.int32(),
};

const jsonSchema = smsProviderConfigVariants.inputSchema(jsonSchemaShape) satisfies ZodValidatorType<SmsProvider, 'cacheKey'>;

export default defineRoute({ permission: adminPermissions.sms.provider.create })(
    apiValidator('json', jsonSchema),
    async (ctx) => {
        const data = ctx.req.valid('json');
        const cacheKey = buildProviderCacheKey(data);
        if (await SmsProviderModel.exists({ cacheKey })) throwApiError(apiErrors.provider.duplicateConfig);
        await SmsProviderModel.create({
            ...data,
            cacheKey,
            createdByAdmin: ctx.adminId!,
        });

        return ctx.createApiSuccessResponse();
    },
);
