import { buildProviderCacheKey } from '@kcs-project/pack/libs/provider';
import { EmailProviderModel } from '@kcs-project/pack/models/email/provider';
import type { EmailProvider } from '@kcs-project/pack/models/email/provider';
import { emailProviderConfigVariants } from '@kcs-project/pack/schemas/email';
import type { ZodValidatorType } from '@kcs-project/pack/types';

export const jsonSchemaShape = {
    apiProxyUrl: z.blankToUndefined(z.url().trim()),
    enabled: z.boolean(),
    name: z.string().trim().min(1).max(64),
    priority: z.int32(),
};

const jsonSchema = emailProviderConfigVariants.inputSchema(jsonSchemaShape) satisfies ZodValidatorType<EmailProvider, 'cacheKey'>;

export default defineRoute({ permission: adminPermissions.email.provider.create })(
    apiValidator('json', jsonSchema),
    async (ctx) => {
        const data = ctx.req.valid('json');
        const cacheKey = buildProviderCacheKey(data);
        if (await EmailProviderModel.exists({ cacheKey })) throwApiError(apiErrors.provider.duplicateConfig);
        await EmailProviderModel.create({
            ...data,
            cacheKey,
            createdByAdmin: ctx.adminId!,
        });

        return ctx.createApiSuccessResponse();
    },
);
