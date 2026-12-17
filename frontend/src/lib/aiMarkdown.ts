/**
 * Normalize AI-generated Markdown and LaTeX math delimiters before passing to
 * react-markdown + remark-math so formulas and nested lists render cleanly.
 */
export function normalizeAiMarkdown(text: string): string {
  if (!text) return "";

  const normalizedLineEndings = text.replace(/\r\n/g, "\n");
  const codeSegmentRegex = /(```[\s\S]*?```|`[^`\n]+`)/g;

  const normalized = normalizedLineEndings
    .split(codeSegmentRegex)
    .map((segment, index) => {
      // Odd indices are captured fenced/inline code segments; keep untouched.
      if (index % 2 === 1) return segment;

      return segment
        .replace(/\\\[([\s\S]*?)\\\]/g, (_, expr: string) => `\n\n$$\n${expr.trim()}\n$$\n\n`)
        .replace(/\\\(([^\n]*?)\\\)/g, (_, expr: string) => `$${expr.trim()}$`)
        .replace(/\$\$([\s\S]*?)\$\$/g, (_, expr: string) => `\n\n$$\n${expr.trim()}\n$$\n\n`);
    })
    .join("");

  return normalized.replace(/\n{3,}/g, "\n\n").trim();
}
