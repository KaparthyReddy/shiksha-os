/**
 * Finds the installed model a configured name refers to. "llama3.2" means whichever llama3.2 tag is
 * installed (the :latest tag if there is one), so a short name in .env keeps working.
 */
export function resolveModel(configured: string, installed: string[]): string | null {
  if (installed.includes(configured)) return configured;
  if (!configured.includes(":")) {
    if (installed.includes(`${configured}:latest`)) return `${configured}:latest`;
    const tagged = installed.filter((n) => n.startsWith(`${configured}:`)).sort();
    if (tagged.length > 0) return tagged[0]!;
  }
  return null;
}
