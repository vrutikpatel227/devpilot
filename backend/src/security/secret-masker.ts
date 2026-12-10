const SECRET_PATTERNS: RegExp[] = [
  /sk-[a-zA-Z0-9_-]{12,}/g,
  /ghp_[a-zA-Z0-9]{16,}/g,
  /github_pat_[a-zA-Z0-9_]{16,}/g,
  /whsec_[a-zA-Z0-9_-]{12,}/g,
  /Bearer\s+[a-zA-Z0-9._-]{10,}/gi,
  /(?:api_key|apikey|secret|token|password|passwd|database_url)\s*[:=]\s*["']?[^\s"'\n]{6,}["']?/gi,
  /postgres(?:ql)?:\/\/[^\s"']+/gi,
];

/**
 * Redacts credentials, tokens, and connection strings before storing logs
 * or returning messages to external AI models or clients.
 */
export function maskSecrets(input: string): string {
  if (!input) return input;
  let masked = input;
  for (const pattern of SECRET_PATTERNS) {
    masked = masked.replace(pattern, (match) => {
      const eqIdx = match.search(/[:=]/);
      if (eqIdx > 0 && !match.startsWith("postgres")) {
        return `${match.slice(0, eqIdx + 1)}[REDACTED]`;
      }
      if (match.toLowerCase().startsWith("bearer ")) {
        return "Bearer [REDACTED]";
      }
      return "[REDACTED_SECRET]";
    });
  }
  return masked;
}
