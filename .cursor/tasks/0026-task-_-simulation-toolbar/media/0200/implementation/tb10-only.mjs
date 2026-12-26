// Локальный прогон только TB-10; не входит в принятые проверки.
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../../../../../ui/tests/server.mjs';

const require = createRequire('/opt/ui-check/package.json');
const { chromium } = require('playwright');
const uiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../ui');

const mod = await import(path.join(uiRoot, 'tests/simulation-toolbar.mjs').replace('file://', ''));