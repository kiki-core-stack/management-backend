import { discoverRouteDefinitions } from '../../libs/router/discovery';
import {
    assertRouteMiddlewaresMatched,
    registerRoute,
} from '../../libs/router/registry';
import { logger } from '../../logger';
import type { RouteModuleEntry } from '../../types/route';

// Log and skip broken routes so dev keeps running; the generated production loader imports statically, so any failure there fails the worker.
const startTime = performance.now();
const routeDefinitions = await discoverRouteDefinitions();
const routeModules = await Promise.all(
    routeDefinitions.map(async (routeDefinition) => {
        try {
            return await import(routeDefinition.filePath) as RouteModuleEntry['module'];
        } catch (error) {
            logger.error(`Failed to import route at ${routeDefinition.filePath}: ${(error as Error).message}\n`, error);
        }
    }),
);

let registeredRouteCount = 0;
for (const [index, routeDefinition] of routeDefinitions.entries()) {
    const module = routeModules[index];
    if (!module) continue;
    try {
        registerRoute({
            ...routeDefinition,
            module,
        });

        registeredRouteCount++;
    } catch (error) {
        logger.error((error as Error).message);
    }
}

try {
    assertRouteMiddlewaresMatched();
} catch (error) {
    logger.error((error as Error).message);
}

logger.success(`Registered ${registeredRouteCount} routes in ${(performance.now() - startTime).toFixed(2)}ms`);
