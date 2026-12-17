import {
    expect,
    it,
} from 'bun:test';

import type * as Discovery from '@/core/libs/router/discovery';

import { createCoreProject } from '../../../helpers/core-project';

it.serial.each([
    'development',
    'production',
])(
    'discovers and orders the file routes for %s',
    async (environment) => {
        await using project = await createCoreProject();
        const routes = project.join('src/routes');
        for (const file of [
            'index.get.ts',
            'users/[id].get.ts',
            'users/me.get.mjs',
            'users/[id]/index.post.ts',
            'mode.get.dev.ts',
            'mode.get.prod.ts',
            '.well-known/security.txt.get.ts',
            'helper.ts',
        ]) await Bun.write(routes.join(file).value, '');

        const { discoverRouteDefinitions } = await import(project.join('src/core/libs/router/discovery.ts').value) as typeof Discovery;
        const previousEnvironment = process.env.NODE_ENV;
        process.env.NODE_ENV = environment;
        try {
            const definitions = await discoverRouteDefinitions();
            const modeFile = environment === 'production' ? 'mode.get.prod.ts' : 'mode.get.dev.ts';
            const byFile = Object.fromEntries(definitions.map((route) => [
                route.filePath,
                `${route.method} ${route.path}`,
            ]));

            expect(byFile).toEqual({
                [routes.join('.well-known/security.txt.get.ts').value]: 'get /.well-known/security.txt',
                [routes.join('index.get.ts').value]: 'get /',
                [routes.join(modeFile).value]: 'get /mode',
                [routes.join('users/me.get.mjs').value]: 'get /users/me',
                [routes.join('users/[id].get.ts').value]: 'get /users/:id',
                [routes.join('users/[id]/index.post.ts').value]: 'post /users/:id',
            });

            expect(definitions.find(({ path }) => path.startsWith('/users/'))?.path).toBe('/users/me');
        } finally {
            if (previousEnvironment === undefined) delete process.env.NODE_ENV;
            else process.env.NODE_ENV = previousEnvironment;
        }
    },
);

it('ranks a static segment above a param in an earlier position', async () => {
    await using project = await createCoreProject();
    const routes = project.join('src/routes');
    for (const file of [
        '[org]/members/list.get.ts',
        '[tenant]/settings.get.ts',
        'users/[id].get.ts',
        'users/[id]/[tab].get.ts',
    ]) await Bun.write(routes.join(file).value, '');

    const { discoverRouteDefinitions } = await import(project.join('src/core/libs/router/discovery.ts').value) as typeof Discovery;
    expect((await discoverRouteDefinitions()).map(({ path }) => path)).toEqual([
        '/users/:id',
        '/users/:id/:tab',
        '/:tenant/settings',
        '/:org/members/list',
    ]);
});

it('ranks a dotted param like any other param', async () => {
    await using project = await createCoreProject();
    const routes = project.join('src/routes');
    for (const file of [
        'files/[name].json/[action].get.ts',
        'files/[name]/download.get.ts',
    ]) await Bun.write(routes.join(file).value, '');

    const { discoverRouteDefinitions } = await import(project.join('src/core/libs/router/discovery.ts').value) as typeof Discovery;
    expect((await discoverRouteDefinitions()).map(({ path }) => path)).toEqual([
        '/files/:name/download',
        '/files/:name.json/:action',
    ]);
});

it('orders routes of equal rank by file path regardless of file system order', async () => {
    await using project = await createCoreProject();
    const routes = project.join('src/routes');
    // tmpfs lists entries newest first, so this creation order differs from the sorted order.
    for (const file of [
        'posts.get.ts',
        'users.get.ts',
        'archive/index.get.ts',
    ]) await Bun.write(routes.join(file).value, '');

    const { discoverRouteDefinitions } = await import(project.join('src/core/libs/router/discovery.ts').value) as typeof Discovery;
    expect((await discoverRouteDefinitions()).map(({ path }) => path)).toEqual([
        '/archive',
        '/posts',
        '/users',
    ]);
});
