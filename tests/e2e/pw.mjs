// Resolve Playwright (globally provided in the cloud sandbox, or from devDependencies locally).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require('playwright-core'); }
export const chromium = pw.chromium;
