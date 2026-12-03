import { ProviderError } from '@kcs-project/pack/libs/provider/errors/provider-error';
import { SmsProviderModel } from '@kcs-project/pack/models/sms/provider';
import { smsProviders } from '@kcs-project/pack/providers/sms';

export default defineRoute({ permission: adminPermissions.sms.provider.refreshBalance })(
    async (ctx) => {
        const smsProvider = await SmsProviderModel.findByRouteIdOrThrowNotFoundError(ctx);
        let balance: string;
        try {
            balance = await smsProviders.get(smsProvider.toObject()).getAccountBalance();
        } catch (error) {
            if (!(error instanceof ProviderError)) throw error;
            // The stored balance is kept when the query fails.
            throwApiError(
                apiErrors.common.serviceUnavailable,
                {
                    cause: error,
                    message: getErrorMessage(error),
                },
            );
        }

        // The config may have switched to another account during the query; that balance belongs to the old one.
        const { matchedCount } = await SmsProviderModel.updateOne(
            {
                _id: smsProvider._id,
                cacheKey: smsProvider.cacheKey,
            },
            { $set: { balance } },
        );

        if (!matchedCount) throwApiError(apiErrors.common.conflict);
        return ctx.createApiSuccessResponse();
    },
);
