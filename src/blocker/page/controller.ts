import { Cosmetics } from './cosmetic';
import { mountZapper } from './zapper';
import type { PageConfig } from '../types';
export interface PagePorts {
  config(): Promise<PageConfig>;
  save(selector: string): Promise<void>;
  remove(selector: string): Promise<void>;
}
/** A single isolated-world controller per document. History URLs never leave the page. */
export class BlockerPage {
  engine = new Cosmetics([], false);
  private zapper: (() => void) | null = null;
  private generation = 0;
  private disposed = false;
  private href = location.href;
  private navigationTimer: ReturnType<typeof setInterval> | undefined;
  constructor(private ports: PagePorts) {}
  async start(): Promise<void> {
    await this.refresh();
    if (this.disposed) return;
    this.watchNavigation();
    window.addEventListener('pagehide', this.onHide);
    window.addEventListener('pageshow', this.onShow);
  }
  private watchNavigation(): void {
    clearInterval(this.navigationTimer);
    // Sparse URL equality check catches pushState without main-world monkey patches or webNavigation.
    this.navigationTimer = setInterval(() => {
      if (location.href !== this.href) {
        this.href = location.href;
        void this.refresh();
      }
    }, 1000);
  }
  private onHide = (event: PageTransitionEvent): void => {
    if (!event.persisted) {
      this.dispose();
      return;
    }
    this.engine.stop();
    this.zapper?.();
    this.zapper = null;
    clearInterval(this.navigationTimer);
  };
  private onShow = (event: PageTransitionEvent): void => {
    if (event.persisted && !this.disposed) {
      void this.refresh();
      this.watchNavigation();
    }
  };
  async refresh(): Promise<void> {
    const generation = ++this.generation;
    try {
      const config = await this.ports.config();
      if (this.disposed || generation !== this.generation) return;
      this.engine.configure(config.rules, config.restoreScroll);
      if (config.enabled) this.engine.start();
      else {
        this.zapper?.();
        this.zapper = null;
      }
    } catch {
      this.engine.stop();
    }
  }
  zap(): void {
    this.zapper?.();
    this.zapper = mountZapper(
      this.engine,
      { save: this.ports.save, remove: this.ports.remove },
      () => {
        this.zapper = null;
      },
    );
  }
  undo(): void {
    this.engine.stop();
  }
  dispose = (): void => {
    this.disposed = true;
    this.generation++;
    clearInterval(this.navigationTimer);
    this.zapper?.();
    this.zapper = null;
    this.engine.stop();
    window.removeEventListener('pagehide', this.onHide);
    window.removeEventListener('pageshow', this.onShow);
  };
}
