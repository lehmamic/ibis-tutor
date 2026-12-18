// Why only a whole link: the output arrives in pieces.
// eslint-disable-next-line no-control-regex
const WHOLE_LINKS = /https:\/\/[^\s\x07\x1b"'<>]+(?=[\s\x07\x1b"'<>])/g;

export function loginLink(output: string, allowedHost: (host: string) => boolean): string | undefined {
  return [...output.matchAll(WHOLE_LINKS)]
    .map(([link]) => link)
    .find((link) => URL.canParse(link) && allowedHost(new URL(link).hostname));
}
