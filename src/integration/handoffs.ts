import type { AddDownload, JobView } from '../downloads/types';
import type { IntegrationSettings } from './settings';
import { candidateInput, handoffDecision } from './interception';
export interface Handoff {
  browserId: number;
  jobId: string;
}
export interface HandoffPorts {
  load(): Promise<Handoff[]>;
  save(records: Handoff[]): Promise<void>;
  settings(): Promise<IntegrationSettings>;
  exclusions(): Promise<string[]>;
  granted(url: string): Promise<boolean>;
  replayable(url: string): boolean;
  stage(input: AddDownload): Promise<string>;
  start(id: string): Promise<void>;
  discard(id: string): Promise<void>;
  jobs(): Promise<JobView[]>;
  browser(id: number): Promise<chrome.downloads.DownloadItem | undefined>;
  cancelOriginal(id: number): Promise<void>;
}
/** Originals are never paused. Persist the association before starting the candidate. */
export class Handoffs {
  private tail = Promise.resolve();
  constructor(private ports: HandoffPorts) {}
  private serialize(action: () => Promise<void>): Promise<void> {
    const next = this.tail.catch(() => undefined).then(action);
    this.tail = next;
    return next;
  }
  consider(item: chrome.downloads.DownloadItem): Promise<void> {
    return this.serialize(async () => {
      const records = await this.ports.load();
      if (records.some((record) => record.browserId === item.id)) return;
      const input = candidateInput(
        item,
        await this.ports.settings(),
        await this.ports.exclusions(),
      );
      if (!input || !this.ports.replayable(input.url) || !(await this.ports.granted(input.url)))
        return;
      const id = await this.ports.stage(input);
      try {
        records.push({ browserId: item.id, jobId: id });
        await this.ports.save(records);
        await this.ports.start(id);
      } catch (error) {
        await this.ports.discard(id);
        throw error;
      }
    });
  }
  reconcile(): Promise<void> {
    return this.serialize(async () => {
      const records = await this.ports.load();
      if (!records.length) return;
      const jobs = await this.ports.jobs(),
        settings = await this.ports.settings(),
        exclusions = await this.ports.exclusions();
      const pending: Handoff[] = [];
      for (const record of records) {
        const job = jobs.find((item) => item.id === record.jobId);
        if (!job) continue;
        const browser = await this.ports.browser(record.browserId);
        const eligible =
          browser &&
          candidateInput(browser, settings, exclusions) &&
          (await this.ports.granted(browser.finalUrl));
        const decision = handoffDecision(browser, job, Boolean(eligible));
        if (decision === 'wait') {
          pending.push(record);
          continue;
        }
        if (decision === 'cancel-browser') {
          // cancel may race completion; never remove or erase the browser's finished file.
          try {
            await this.ports.cancelOriginal(record.browserId);
          } catch {
            await this.ports.discard(job.id);
          }
        } else await this.ports.discard(job.id);
      }
      await this.ports.save(pending);
    });
  }
}
