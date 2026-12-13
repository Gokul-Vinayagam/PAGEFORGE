import type { ReactNode } from 'react';

const paths = {
  arrow: 'M6 18 18 6M6 6h12v12',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  shield: 'M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6l-8-3Z',
  target: 'M12 2v5m0 10v5M2 12h5m10 0h5M7 7h10v10H7Z',
  code: 'm8 8-4 4 4 4m8-8 4 4-4 4m-5 2 2-12',
  sliders: 'M4 6h16M4 12h16M4 18h16M9 4v4m6 4v4m-4 4v4',
  play: 'm8 4 12 8-12 8V4Z',
  film: 'M3 5h18v14H3V5Zm4 0v14m10-14v14M3 9h4m10 0h4M3 15h4m10 0h4',
  zap: 'M13 2 4 14h7l-1 8 10-12h-7l0-8Z',
  settings: 'M4 7h16M4 17h16M8 4v6m8 4v6',
} as const;

export function Icon({ name }: { name: keyof typeof paths }): ReactNode {
  return (
    <svg
      className="icon"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
