import bunProductionPlugins from '@/plugins/bun/production';

import { runBuild } from '../../build';

import * as corePaths from './constants/paths';
import { logger } from './logger';

await import('./generators/routes/production');

logger.info('Starting build...');
await runBuild({
    entrypoints: [
        corePaths.projectSrcDir.join('core/entrypoints/production.ts').value,
        corePaths.projectSrcDir.join('index.ts').value,
    ],
    plugins: bunProductionPlugins,
    root: corePaths.projectSrcDir.value,
    splitting: true,
});
