import { BlockerPage } from '../../src/blocker/page/controller';
import { parseList } from '../../src/blocker/parser';
import { stableSelector } from '../../src/blocker/page/selector';
import type { PageConfig } from '../../src/blocker/types';
let config: PageConfig = {
  enabled: true,
  restoreScroll: true,
  rules: parseList('##.advertisement\n##.promo-overlay').cosmetic,
};
const saved: string[] = [];
const page = new BlockerPage({
  config: async () => config,
  save: async (selector) => {
    saved.push(selector);
  },
  remove: async (selector) => {
    const i = saved.indexOf(selector);
    if (i >= 0) saved.splice(i, 1);
  },
});
await page.start();
Object.assign(window, {
  blockerFixture: {
    page,
    saved,
    setRules: async (text: string) => {
      config = { ...config, rules: parseList(text).cosmetic };
      await page.refresh();
    },
    selector: (query: string) => {
      const element = document.querySelector(query);
      if (!element) throw new Error('Missing fixture element');
      return stableSelector(element);
    },
    stats: () => page.engine.diagnose(),
  },
});
