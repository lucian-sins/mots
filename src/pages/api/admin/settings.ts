import { adminPost, runSettings } from "../../../lib/admin";

export const prerender = false;

/**
 * POST /api/admin/settings (JSON, admins only)
 *   { signupsOpen?, announcement?, ttsEnabled?, ttsMonthlyChars? } -> { settings, ttsUsed }
 */
export const POST = adminPost((client, actor, data) => runSettings(client, actor, data));
