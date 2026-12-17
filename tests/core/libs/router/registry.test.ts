import {
    afterAll,
    beforeAll,
    expect,
    expectTypeOf,
    it,
} from 'bun:test';

import { validator } from 'hono/validator';

import type * as App from '@/core/app';
import type * as RouteGlobals from '@/core/globals/route';
import type * as Registry from '@/core/libs/router/registry';

import { createCoreProject } from '../../../helpers/core-project';

const project = await createCoreProject();
afterAll(async () => await project.remove());
const core = project.join('src/core');
const { honoApp } = await import(core.join('app.ts').value) as typeof App;
const { defineRoute } = await import(core.join('globals/route.ts').value) as typeof RouteGlobals;
const { registerRoute, useRouteMiddleware } = await import(core.join('libs/router/registry.ts').value) as typeof Registry;

beforeAll(() => {
    useRouteMiddleware(
        '/users/*',
        async (ctx, route, next) => {
            ctx.header('X-Matched-Route', route.path);
            await next();
        },
    );

    useRouteMiddleware(
        '/users/:id',
        async (ctx, route, next) => {
            ctx.header('X-Route-Summary', route.meta.docs?.summary);
            await next();
        },
    );

    registerRoute({
        filePath: 'users/[id].get.ts',
        method: 'get',
        module: {
            default: defineRoute({ docs: { summary: 'Find user' } })(
                validator('param', ({ id }) => ({ id: Number(id) })),
                (ctx) => {
                    const input = ctx.req.valid('param');
                    expectTypeOf(input).toEqualTypeOf<{ id: number }>();
                    return ctx.json({
                        ...input,
                        file: ctx.var.route.filePath,
                    });
                },
            ),
        },
        path: '/users/:id',
    });

    for (const [path, body] of [
        [
            '/jobs:cancel',
            'cancel',
        ],
        [
            '/jobs:retry',
            'retry',
        ],
    ] as const) {
        registerRoute({
            filePath: `${path.slice(1)}.post.ts`,
            method: 'post',
            module: { default: defineRoute()((ctx) => ctx.text(body)) },
            path,
        });
    }

    for (const path of [
        '/users',
        '/users-archive',
    ]) {
        const filePath = `${path.slice(1)}.post.ts`;
        registerRoute({
            filePath,
            method: 'post',
            module: { default: defineRoute()((ctx) => ctx.text('created')) },
            path,
        });
    }
});

it('passes route metadata and validated input through the middleware chain', async () => {
    const response = await honoApp.request('/users/42');
    expect(await response.json()).toEqual({
        file: 'users/[id].get.ts',
        id: 42,
    });

    expect(response.headers.get('X-Matched-Route')).toBe('/users/:id');
    expect(response.headers.get('X-Route-Summary')).toBe('Find user');
});

it.each([
    [
        '/users',
        '/users',
    ],
    [
        '/users-archive',
        null,
    ],
] as const)(
    'matches wildcard middleware at the segment boundary for %s',
    async (path, expected) => {
        const response = await honoApp.request(path, { method: 'POST' });
        expect(response.status).toBe(200);
        expect(response.headers.get('X-Matched-Route')).toBe(expected);
        expect(response.headers.get('X-Route-Summary')).toBeNull();
    },
);

it.each([
    [
        'users/[id]/index.get.ts',
        '/users/:id',
    ],
    [
        'users/[slug]/index.get.ts',
        '/users/:slug',
    ],
])(
    'reports both files when %s registers the method and path again',
    (filePath, path) => {
        expect(() => registerRoute({
            filePath,
            method: 'get',
            module: { default: defineRoute()((ctx) => ctx.text('duplicate')) },
            path,
        })).toThrow(`Duplicate route GET ${path} at ${filePath}, already registered by users/[id].get.ts`);
    },
);

it.each([
    [
        '/jobs:cancel',
        'cancel',
    ],
    [
        '/jobs:retry',
        'retry',
    ],
])(
    'keeps %s, which differs from its sibling only after a colon inside a segment',
    async (path, body) => {
        const response = await honoApp.request(path, { method: 'POST' });
        expect(await response.text()).toBe(body);
    },
);

it.each([
    'users/*',
    '/users*',
    '/users/*/posts',
])(
    'rejects the route middleware pattern %s',
    async (pattern) => {
        await using freshProject = await createCoreProject();
        const { useRouteMiddleware: useFreshRouteMiddleware } = await import(freshProject.join('src/core/libs/router/registry.ts').value) as typeof Registry;
        expect(() => useFreshRouteMiddleware(pattern, async (_ctx, _route, next) => await next()))
            .toThrow(`Invalid route middleware pattern: ${pattern}`);
    },
);

it('rejects middleware registered after the routes are loaded', () => {
    expect(() => useRouteMiddleware('/*', async (_ctx, _route, next) => await next()))
        .toThrow('Route middlewares must be registered before routes are loaded');
});

it('rejects route middleware patterns that matched no routes', async () => {
    await using freshProject = await createCoreProject();
    const freshCore = freshProject.join('src/core');
    const { defineRoute: defineFreshRoute } = await import(freshCore.join('globals/route.ts').value) as typeof RouteGlobals;
    const {
        registerRoutes,
        useRouteMiddleware: useFreshRouteMiddleware,
    } = await import(freshCore.join('libs/router/registry.ts').value) as typeof Registry;

    for (const pattern of [
        '/admin/*',
        '/admin/:orgId/*',
        '/users',
    ]) {
        useFreshRouteMiddleware(pattern, async (_ctx, _route, next) => await next());
    }

    expect(() => registerRoutes([
        {
            filePath: 'admin/[org]/users.get.ts',
            method: 'get',
            module: { default: defineFreshRoute()((ctx) => ctx.text('users')) },
            path: '/admin/:org/users',
        },
    ])).toThrow('Route middleware patterns matched no routes: /admin/:orgId/*, /users');
});
