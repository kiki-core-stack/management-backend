import { SmsProviderModel } from '@kcs-project/pack/models/sms/provider';

export default defineRoute({ permission: adminPermissions.sms.provider.toggle })(
    apiValidator('json', z.object({ enabled: z.boolean() })),
    async (ctx) => {
        await SmsProviderModel.updateByRouteIdOrThrowNotFoundError(
            ctx,
            {
                $set: {
                    ...ctx.req.valid('json'),
                    editedByAdmin: ctx.adminId,
                },
            },
        );

        return ctx.createApiSuccessResponse();
    },
);
