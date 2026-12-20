/** Глобальные дефолты headless Chromium для test:browser и test:full. */

import { createRequire } from "node:module";
import { applyLegacyPlaywrightPreload } from "../../dev/browser-test-profile.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

applyLegacyPlaywrightPreload(chromium);