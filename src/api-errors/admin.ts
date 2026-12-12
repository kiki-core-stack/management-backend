import { defineApiErrors } from '@kcs-project/pack/hono-backend/libs/api/error';

export const { cannotDeleteSelf } = defineApiErrors(
    { cannotDeleteSelf: { status: 409 } },
    appLocaleCatalogs,
    (messages) => messages.apiErrors.admin,
);
