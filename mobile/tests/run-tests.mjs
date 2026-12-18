import { registerHooks } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SRC_ROOT = path.resolve('e:/Rakib Hossain/python/ui-design/mobile/src');

function resolveTsFile(candidatePath) {
  if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
    return fs.realpathSync.native(candidatePath);
  }
  for (const ext of ['.ts', '.tsx']) {
    if (fs.existsSync(candidatePath + ext)) {
      return fs.realpathSync.native(candidatePath + ext);
    }
  }
  for (const idx of ['index.ts', 'index.tsx']) {
    const p = path.join(candidatePath, idx);
    if (fs.existsSync(p)) {
      return fs.realpathSync.native(p);
    }
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const target = resolveTsFile(path.join(SRC_ROOT, specifier.slice(2)));
      if (target) {
        return { shortCircuit: true, url: pathToFileURL(target).href };
      }
    }
    if (specifier.startsWith('./') || specifier.startsWith('../')) {
      if (context.parentURL?.startsWith('file://')) {
        const parentDir = path.dirname(fileURLToPath(context.parentURL));
        const resolved = resolveTsFile(path.resolve(parentDir, specifier));
        if (resolved) {
          return { shortCircuit: true, url: pathToFileURL(resolved).href };
        }
      }
    }
    return nextResolve(specifier, context);
  },
});

const { runDomainAndOfflineTests } = await import('./domain-and-offline.test.mjs');
await runDomainAndOfflineTests();
