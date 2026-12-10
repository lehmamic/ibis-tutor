export type JsonTokenKind = 'key' | 'string' | 'number' | 'literal' | 'punct' | 'space';

export type JsonToken = { kind: JsonTokenKind; text: string };

const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(true|false|null)|([{}[\],:])|(\s+)|(.)/g;

export function jsonTokens(json: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  for (const [, string, colon, number, literal, punct, space, other] of json.matchAll(TOKEN)) {
    if (string !== undefined) {
      tokens.push({ kind: colon ? 'key' : 'string', text: string });
      if (colon) tokens.push({ kind: 'punct', text: colon });
    } else if (number !== undefined) tokens.push({ kind: 'number', text: number });
    else if (literal !== undefined) tokens.push({ kind: 'literal', text: literal });
    else if (punct !== undefined) tokens.push({ kind: 'punct', text: punct });
    else if (space !== undefined) tokens.push({ kind: 'space', text: space });
    else tokens.push({ kind: 'punct', text: other });
  }
  return tokens;
}

export type TextPart = { text: string; hit: boolean };

export function markedParts(text: string, needle: string): TextPart[] {
  const wanted = needle.trim().toLowerCase();
  if (!wanted) return [{ text, hit: false }];
  const parts: TextPart[] = [];
  const lower = text.toLowerCase();
  let from = 0;
  for (let at = lower.indexOf(wanted); at !== -1; at = lower.indexOf(wanted, from)) {
    if (at > from) parts.push({ text: text.slice(from, at), hit: false });
    parts.push({ text: text.slice(at, at + wanted.length), hit: true });
    from = at + wanted.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), hit: false });
  return parts;
}
