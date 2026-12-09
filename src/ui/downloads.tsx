import { Icon } from './icon';
import type { ReactNode } from 'react';
import { PageLayout } from './components';

export function Downloads(): ReactNode {
  return (
    <PageLayout title="A home for every download." eyebrow="WORKSPACE / DOWNLOADS">
      <p className="lede">The download workspace is taking shape. The engine comes next.</p>
      <section className="empty-state">
        <div className="download-glyph" aria-hidden="true">
          <Icon name="download" />
        </div>
        <span className="tag">COMING IN PHASE 02</span>
        <h2>Ready for the first byte.</h2>
        <p>
          This is the manager shell. Downloads, queues, and interception are not active in this
          build.
        </p>
        <div className="future-features">
          <span>Segment progress</span>
          <span>Pause & resume</span>
          <span>Local recovery</span>
        </div>
      </section>
      <div className="roadmap-note">
        <span className="step">NEXT</span>
        <div>
          <h2>Built for interruptions</h2>
          <p>
            The planned engine will persist segment state so that service-worker sleep does not lose
            your queue. Range support and restart recovery will be tested before it is enabled.
          </p>
        </div>
      </div>
    </PageLayout>
  );
}
