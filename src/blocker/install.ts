import type { BlockerConfig, Pause } from './types';
import { compile, sessionRules, staticRules, DYNAMIC_CAP, SESSION_CAP } from './compile';
export interface RuleApi {
  getDynamicRules(): Promise<chrome.declarativeNetRequest.Rule[]>;
  getSessionRules(): Promise<chrome.declarativeNetRequest.Rule[]>;
  getEnabledRulesets(): Promise<string[]>;
  getAvailableStaticRuleCount(): Promise<number>;
  updateDynamicRules(options: chrome.declarativeNetRequest.UpdateRuleOptions): Promise<void>;
  updateSessionRules(options: chrome.declarativeNetRequest.UpdateRuleOptions): Promise<void>;
  updateEnabledRulesets(options: chrome.declarativeNetRequest.UpdateRulesetOptions): Promise<void>;
}
/** Chrome updates each rule class atomically, but not all classes together. Roll back on failure. */
export async function installRules(
  api: RuleApi,
  config: BlockerConfig,
  never: string[],
  id: string,
  pauses: Pause[],
): Promise<ReturnType<typeof compile>> {
  const plan = compile(config, never, id),
    session = sessionRules(pauses);
  const [rawOldDynamic, oldSession, oldStatic, available] = await Promise.all([
    api.getDynamicRules(),
    api.getSessionRules(),
    api.getEnabledRulesets(),
    api.getAvailableStaticRuleCount(),
  ]);
  const oldDynamic = rawOldDynamic.filter((r) => r.id < 200_000);
  if (plan.dynamic.length > DYNAMIC_CAP || session.length > SESSION_CAP)
    throw new Error('Rule quota exceeded.');
  const packaged = staticRules();
  const addedStatic = plan.staticIds
    .filter((s) => !oldStatic.includes(s))
    .reduce((sum, id) => sum + (packaged[id]?.length ?? 0), 0);
  if (available < addedStatic)
    throw new Error('Insufficient shared static rule capacity; no changes applied.');
  const replaceDynamic = (rules: chrome.declarativeNetRequest.Rule[]) =>
    api.updateDynamicRules({
      removeRuleIds: [...new Set([...oldDynamic, ...plan.dynamic].map((r) => r.id))],
      addRules: rules,
    });
  const replaceSession = (rules: chrome.declarativeNetRequest.Rule[]) =>
    api.updateSessionRules({
      removeRuleIds: [...new Set([...oldSession, ...session].map((r) => r.id))],
      addRules: rules,
    });
  try {
    await api.updateEnabledRulesets({ disableRulesetIds: ['ads', 'trackers'] });
    await replaceDynamic(plan.dynamic);
    await replaceSession(session);
    await api.updateEnabledRulesets({ enableRulesetIds: plan.staticIds });
  } catch (error) {
    try {
      await api.updateEnabledRulesets({ disableRulesetIds: ['ads', 'trackers'] });
      await replaceDynamic(oldDynamic);
      await replaceSession(oldSession);
      await api.updateEnabledRulesets({ enableRulesetIds: oldStatic });
    } catch {
      throw new Error(
        'Rule update and rollback failed. Disable PageForge in browser extensions, reload it, and review diagnostics.',
      );
    }
    throw error;
  }
  return plan;
}
