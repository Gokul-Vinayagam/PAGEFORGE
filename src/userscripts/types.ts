export type RunAt = 'document_start' | 'document_end' | 'document_idle';

export interface UserScriptRecord {
  id: string;
  name: string;
  namespace: string;
  version: string;
  description: string;
  code: string;
  matches: string[];
  includes: string[];
  excludes: string[];
  runAt: RunAt;
  grants: string[];
  enabled: boolean;
  trusted: boolean;
  updatedAt: number;
}

export interface CssSnippetRecord {
  id: string;
  name: string;
  matchPattern: string;
  css: string;
  enabled: boolean;
  updatedAt: number;
}

export interface ScriptsExportBundle {
  version: 1;
  scripts: UserScriptRecord[];
  styles: CssSnippetRecord[];
}
