import { listApiErrorCodes } from '@kcs-project/pack/hono-backend/libs/api/error';

// Frontends generate their error code types from this list.
export default defineRoute({
    noLoginRequired: true,
    permission: 'ignore',
})((ctx) => ctx.createApiSuccessResponse({ codes: listApiErrorCodes(apiErrors) }));
