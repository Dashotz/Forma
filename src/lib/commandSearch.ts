import type { ToolDefinition } from "../types/forma";

/** Filters tools by name, description, category, or accepted file extensions (e.g. "jfif", "svg", "ocr"). */
export function filterPaletteTools(
  tools: ToolDefinition[],
  query: string
): ToolDefinition[] {
  const q = query.trim().toLowerCase();
  if (!q) return tools;
  const tokens = q.split(/\s+/).filter(Boolean);
  return tools.filter((tool) => {
    const haystack = [
      tool.name,
      tool.shortName,
      tool.description,
      tool.category,
      tool.acceptedLabel,
      ...tool.acceptedExtensions,
    ]
      .join(" ")
      .toLowerCase();
    return tokens.every((tok) => haystack.includes(tok));
  });
}

