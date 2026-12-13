import { parser as cssParser } from '@lezer/css';
import { parser as jsParser } from '@lezer/javascript';

export interface SyntaxDiagnostic {
  line: number;
  column: number;
  message: string;
}

function lineColumn(text: string, offset: number): { line: number; column: number } {
  const before = text.slice(0, Math.max(0, offset));
  const lines = before.split('\n');
  return { line: lines.length, column: (lines[lines.length - 1]?.length ?? 0) + 1 };
}

export function lintSyntax(language: 'css' | 'javascript', code: string): SyntaxDiagnostic[] {
  if (!code.trim()) return [];
  const tree = language === 'css' ? cssParser.parse(code) : jsParser.parse(code);
  const diagnostics: SyntaxDiagnostic[] = [];
  const cursor = tree.cursor();
  do {
    if (cursor.type.isError) {
      const { line, column } = lineColumn(code, cursor.from);
      diagnostics.push({
        line,
        column,
        message: `${language.toUpperCase()} syntax error near line ${line}, column ${column}.`,
      });
      if (diagnostics.length >= 25) break;
    }
  } while (cursor.next());
  return diagnostics;
}
