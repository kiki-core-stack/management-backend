import {
    expect,
    it,
} from 'bun:test';

import { describeRoute } from 'hono-openapi';
import * as z from 'zod';

import type * as App from '@/core/app';
import type * as RouteGlobals from '@/core/globals/route';
import type * as OpenApi from '@/core/libs/openapi';
import type * as Registry from '@/core/libs/router/registry';

import { createCoreProject } from '../../helpers/core-project';

it('merges route responses by status and replaces shared defaults for an overridden method', async () => {
    await using project = await createCoreProject();
    const core = project.join('src/core');
    const { honoApp } = await import(core.join('app.ts').value) as typeof App;
    const { createOpenApiDocumentHandler, routeDocsToDescribeRouteOptions } = await import(core.join('libs/openapi.ts').value) as typeof OpenApi;

    honoApp.get('/users/:id', describeRoute(routeDocsToDescribeRouteOptions({ responses: { 200: z.number() } })), (ctx) => ctx.json(42));
    honoApp.post('/users', describeRoute({ summary: 'Create user' }), (ctx) => ctx.text('created', 201));
    honoApp.get(
        '/schema',
        createOpenApiDocumentHandler({
            defaultDocs: {
                responses: {
                    200: z.string(),
                    404: { description: 'Missing user' },
                },
            },
            defaultOptions: { POST: { responses: { 201: { description: 'Created user' } } } },
        }),
    );

    const response = await honoApp.request('/schema');
    const document = await response.json();
    expect(document).toHaveProperty('paths./users/{id}.get.responses.200.content.application/json.schema.type', 'number');
    expect(document).toHaveProperty('paths./users/{id}.get.responses.404', { description: 'Missing user' });
    expect(document).toHaveProperty('paths./users.post.responses', { 201: { description: 'Created user' } });
});

it('merges the responses declared by route middlewares into a flat `oneOf` per status', async () => {
    await using project = await createCoreProject();
    const core = project.join('src/core');
    const { honoApp } = await import(core.join('app.ts').value) as typeof App;
    const { defineRoute } = await import(core.join('globals/route.ts').value) as typeof RouteGlobals;
    const { createOpenApiDocumentHandler } = await import(core.join('libs/openapi.ts').value) as typeof OpenApi;
    const { registerRoutes, useRouteMiddleware } = await import(core.join('libs/router/registry.ts').value) as typeof Registry;

    const createErrorSchema = (id: string) => z.object({ errorCode: z.literal(id) }).meta({ id });
    const expired = createErrorSchema('Expired');
    const forbidden = createErrorSchema('Forbidden');
    const invalid = createErrorSchema('Invalid');
    const limited = createErrorSchema('Limited');
    const missing = createErrorSchema('Missing');

    useRouteMiddleware(
        '/orders/*',
        async (_ctx, _route, next) => await next(),
        {
            responses: ({ method }) => ({
                400: z.discriminatedUnion(
                    'errorCode',
                    [
                        missing,
                        expired,
                    ],
                ),
                401: expired,
                ...method === 'post' && { 403: forbidden },
            }),
        },
    );

    useRouteMiddleware('/orders/*', async (_ctx, _route, next) => await next(), { responses: () => ({ 400: limited }) });
    const docs = {
        responses: {
            400: z.discriminatedUnion(
                'errorCode',
                [
                    invalid,
                    missing,
                ],
            ),
            401: {
                description: 'Login required',
                schema: expired,
            },
        },
    };

    registerRoutes(([
        'post',
        'get',
    ] as const).map((method) => ({
        filePath: `orders/index.${method}.ts`,
        method,
        module: { default: defineRoute({ docs })((ctx) => ctx.text('orders')) },
        path: '/orders',
    })));

    honoApp.get('/schema', createOpenApiDocumentHandler());
    const { paths } = await (await honoApp.request('/schema')).json() as { paths: Record<string, Record<string, { responses: unknown }>> };
    const toRef = (id: string) => ({ $ref: `#/components/schemas/${id}` });
    const toResponse = (description: string, schema: unknown) => ({
        content: { 'application/json': { schema } },
        description,
    });

    const responses = {
        400: toResponse(
            'Bad Request',
            {
                oneOf: [
                    'Invalid',
                    'Missing',
                    'Expired',
                    'Limited',
                ].map(toRef),
            },
        ),
        401: toResponse('Login required', toRef('Expired')),
    };

    expect(paths['/orders']!.get!.responses).toEqual(responses);
    expect(paths['/orders']!.post!.responses).toEqual({
        ...responses,
        403: toResponse('Forbidden', toRef('Forbidden')),
    });
});
