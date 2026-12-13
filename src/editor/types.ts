export type EditType = 'hide' | 'remove' | 'block-similar' | 'style';

export interface StylePayload {
  color?: string;
  backgroundColor?: string;
  fontSize?: string;
  fontFamily?: string;
  padding?: string;
  margin?: string;
  maxWidth?: string;
  display?: string;
  customCss?: string;
}

export interface PageEdit {
  id: string;
  origin: string;
  pathPattern: string;
  type: EditType;
  selector: string;
  payload: StylePayload | null;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface EditorExportBundle {
  version: 1;
  edits: PageEdit[];
}
