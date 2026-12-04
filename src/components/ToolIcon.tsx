import {
  FileCode2,
  FileImage,
  FilePlus2,
  Files,
  FileSpreadsheet,
  FileType2,
  FileUp,
  Hash,
  Image as ImageIcon,
  LayoutGrid,
  Lock,
  LockOpen,
  Maximize,
  Minimize2,
  Presentation,
  RotateCw,
  ScanText,
  Scissors,
  Stamp,
} from "lucide-react";
import type { ToolId } from "../types/forma";

interface ToolIconProps {
  tool: ToolId;
  className?: string;
}

export function ToolIcon({ tool, className = "h-4 w-4" }: ToolIconProps) {
  const props = { className, strokeWidth: 1.75 };
  switch (tool) {
    case "pdf-merge":
      return <Files {...props} />;
    case "pdf-split":
      return <Scissors {...props} />;
    case "pdf-rotate":
      return <RotateCw {...props} />;
    case "pdf-organize":
      return <LayoutGrid {...props} />;
    case "pdf-compress":
      return <Minimize2 {...props} />;
    case "pdf-watermark":
      return <Stamp {...props} />;
    case "pdf-page-numbers":
      return <Hash {...props} />;
    case "pdf-to-images":
      return <FileImage {...props} />;
    case "images-to-pdf":
      return <FilePlus2 {...props} />;
    case "image-convert":
      return <ImageIcon {...props} />;
    case "office-to-pdf":
      return <FileUp {...props} />;
    case "pdf-to-word":
      return <FileType2 {...props} />;
    case "pdf-to-excel":
      return <FileSpreadsheet {...props} />;
    case "pdf-to-pptx":
      return <Presentation {...props} />;
    case "pdf-ocr":
      return <ScanText {...props} />;
    case "image-resize":
      return <Maximize {...props} />;
    case "pdf-protect":
      return <Lock {...props} />;
    case "pdf-unlock":
      return <LockOpen {...props} />;
    case "csv-to-excel":
      return <FileSpreadsheet {...props} />;
    case "markdown-to-pdf":
      return <FileCode2 {...props} />;
  }
}

