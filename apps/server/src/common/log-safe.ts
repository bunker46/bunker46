/**
 * Text from outside, made safe for a log line: without line breaks and other control characters, which
 * could forge log lines or control the terminal that shows them, and of limited length.
 */
export function logSafe(text: string, maxLength = 200): string {
  return text.slice(0, maxLength).replace(/[\p{C}\u2028\u2029]/gu, '?');
}
