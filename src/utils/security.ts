/**
 * Sanitizes a user-provided display username to prevent unsafe characters.
 */
export function sanitizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/[<>"'`&/\\;]/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 24);
}

export function isValidUsername(cleanUsername: string): boolean {
  return cleanUsername.length >= 2 && cleanUsername.length <= 24;
}
