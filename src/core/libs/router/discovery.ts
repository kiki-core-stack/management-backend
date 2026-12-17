import { Glob } from 'bun';

import { sortBy } from 'es-toolkit/array';

import * as corePaths from '../../constants/paths';
import { allowedRouteHttpMethods } from '../../constants/route';
import type {
    RouteDefinition,
    RouteHttpMethod,
} from '../../types/route';

// Functions

/**
 * Route files: `<path>[/index].<method>[.dev|.prod].{ts,mjs}`; `[x]` → `:x`.
 * e.g. `users/[id]/index.get.prod.ts` → `GET /users/:id`, loaded in production only.
 */
export async function discoverRouteDefinitions() {
    const envSuffix = process.env.NODE_ENV === 'production' ? 'prod' : 'dev';
    const filePattern = new RegExp(
        `^(.*?)(?:/index)?\\.(${allowedRouteHttpMethods.join('|')})(?:\\.${envSuffix})?\\.(?:mj|t)s$`,
    );

    const routeDefinitions: RouteDefinition[] = [];
    const scanner = new Glob('**/*.{mj,t}s').scan({
        absolute: true,
        cwd: corePaths.routesDir.value,
        // Include dot directories such as `.well-known`.
        dot: true,
        onlyFiles: true,
    });

    for await (const filePath of scanner) {
        const matches = filePattern.exec(filePath.slice(corePaths.routesDir.value.length));
        if (!matches) continue;
        routeDefinitions.push({
            filePath,
            method: matches[2] as RouteHttpMethod,
            path: matches[1]!.replaceAll(/\[([^/]+)\]/g, ':$1') || '/',
        });
    }

    // Hono runs matching routes in registration order, so register the most specific first.
    // Glob order depends on the file system; the file path tiebreak keeps the generated loader reproducible.
    return sortBy(
        routeDefinitions,
        [
            (route) => routePathToRank(route.path),
            'filePath',
        ],
    );
}

function routePathToRank(path: string) {
    const segments = path.split('/');
    // Compared as strings: segment by segment from the left, so a static prefix outranks any later param.
    return segments.map((segment, i) => {
        if (segment === '*') return i === segments.length - 1 ? '3' : '2';
        // Hono reads `:name.json` as a param named `name.json`, not as a suffix constraint.
        return segment.startsWith(':') ? '1' : '0';
    }).join('');
}
