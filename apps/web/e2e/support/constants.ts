/** Ports and names of the isolated Playwright stack (never the dev API on 3000 / web on 5173, never the `atol` database). */
export const E2E_API_PORT = 3100;
export const E2E_WEB_PORT = 5273;
export const E2E_DB = 'atol_pw';
export const E2E_BULL_PREFIX = 'atol-pw';
export const WEB_URL = `http://localhost:${E2E_WEB_PORT}`;
/** Seeded demo users (apps/api/prisma/seed*.ts). */
export const OPS_EXEC = { identifier: 'exec.mumbai@atol.local', password: 'Demo@12345' };
export const BRANCH_MANAGER = { identifier: 'bm.mumbai@atol.local', password: 'Demo@12345' };
