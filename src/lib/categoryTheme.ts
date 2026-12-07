import type { ToolCategory } from "../types/forma";

export interface CategoryTheme {
  label: string;
  /** Soft icon container for tool cards & sidebar */
  iconBox: string;
  /** Subtle icon-only tint for compact rows */
  iconText: string;
  /** Active filter pill styling */
  activePill: string;
  /** Small semantic indicator dot */
  dot: string;
  /** Subtle card hover border */
  hoverBorder: string;
}

export const CATEGORY_THEME: Record<ToolCategory, CategoryTheme> = {
  pdf: {
    label: "PDF",
    iconBox:
      "border-rose-200/80 bg-rose-50/90 text-rose-600 dark:border-rose-500/25 dark:bg-rose-500/12 dark:text-rose-400",
    iconText: "text-rose-600 dark:text-rose-400",
    activePill:
      "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300",
    dot: "bg-rose-500",
    hoverBorder: "hover:border-rose-300/80 dark:hover:border-rose-500/40",
  },
  office: {
    label: "Office",
    iconBox:
      "border-blue-200/80 bg-blue-50/90 text-blue-600 dark:border-blue-500/25 dark:bg-blue-500/12 dark:text-blue-400",
    iconText: "text-blue-600 dark:text-blue-400",
    activePill:
      "border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-300",
    dot: "bg-blue-500",
    hoverBorder: "hover:border-blue-300/80 dark:hover:border-blue-500/40",
  },
  images: {
    label: "Images",
    iconBox:
      "border-amber-200/80 bg-amber-50/90 text-amber-600 dark:border-amber-500/25 dark:bg-amber-500/12 dark:text-amber-400",
    iconText: "text-amber-600 dark:text-amber-400",
    activePill:
      "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300",
    dot: "bg-amber-500",
    hoverBorder: "hover:border-amber-300/80 dark:hover:border-amber-500/40",
  },
  media: {
    label: "Media",
    iconBox:
      "border-violet-200/80 bg-violet-50/90 text-violet-600 dark:border-violet-500/25 dark:bg-violet-500/12 dark:text-violet-400",
    iconText: "text-violet-600 dark:text-violet-400",
    activePill:
      "border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-500/40 dark:bg-violet-500/15 dark:text-violet-300",
    dot: "bg-violet-500",
    hoverBorder: "hover:border-violet-300/80 dark:hover:border-violet-500/40",
  },
  files: {
    label: "Files",
    iconBox:
      "border-emerald-200/80 bg-emerald-50/90 text-emerald-600 dark:border-emerald-500/25 dark:bg-emerald-500/12 dark:text-emerald-400",
    iconText: "text-emerald-600 dark:text-emerald-400",
    activePill:
      "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300",
    dot: "bg-emerald-500",
    hoverBorder: "hover:border-emerald-300/80 dark:hover:border-emerald-500/40",
  },
  developer: {
    label: "Developer",
    iconBox:
      "border-sky-200/80 bg-sky-50/90 text-sky-600 dark:border-sky-500/25 dark:bg-sky-500/12 dark:text-sky-400",
    iconText: "text-sky-600 dark:text-sky-400",
    activePill:
      "border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300",
    dot: "bg-sky-500",
    hoverBorder: "hover:border-sky-300/80 dark:hover:border-sky-500/40",
  },
  "text-design": {
    label: "Text & Design",
    iconBox:
      "border-fuchsia-200/80 bg-fuchsia-50/90 text-fuchsia-600 dark:border-fuchsia-500/25 dark:bg-fuchsia-500/12 dark:text-fuchsia-400",
    iconText: "text-fuchsia-600 dark:text-fuchsia-400",
    activePill:
      "border-fuchsia-300 bg-fuchsia-50 text-fuchsia-700 dark:border-fuchsia-500/40 dark:bg-fuchsia-500/15 dark:text-fuchsia-300",
    dot: "bg-fuchsia-500",
    hoverBorder: "hover:border-fuchsia-300/80 dark:hover:border-fuchsia-500/40",
  },
  business: {
    label: "Business",
    iconBox:
      "border-teal-200/80 bg-teal-50/90 text-teal-600 dark:border-teal-500/25 dark:bg-teal-500/12 dark:text-teal-400",
    iconText: "text-teal-600 dark:text-teal-400",
    activePill:
      "border-teal-300 bg-teal-50 text-teal-700 dark:border-teal-500/40 dark:bg-teal-500/15 dark:text-teal-300",
    dot: "bg-teal-500",
    hoverBorder: "hover:border-teal-300/80 dark:hover:border-teal-500/40",
  },
};

