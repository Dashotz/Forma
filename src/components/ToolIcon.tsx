import {
  Activity,
  AudioWaveform,
  Barcode,
  Binary,
  Braces,
  Calculator,
  Clapperboard,
  Clock,
  Code2,
  Crop,
  FileArchive,
  FileAudio,
  FileCode2,
  FileDiff,
  FileEdit,
  FileImage,
  FilePlus2,
  Files,
  FileSearch,
  FileSpreadsheet,
  FileType2,
  FileUp,
  Film,
  Fingerprint,
  Hash,
  Image as ImageIcon,
  KeyRound,
  KeySquare,
  Layers,
  LayoutGrid,
  ListMusic,
  Lock,
  LockOpen,
  Maximize,
  Minimize2,
  Monitor,
  Music,
  Network,
  Palette,
  PenTool,
  Presentation,
  QrCode,
  Receipt,
  Regex,
  RotateCw,
  ScanText,
  Scissors,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Stamp,
  Terminal,
  Timer,
  Type,
  Video,
  Wand2,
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
    case "image-edit":
      return <Crop {...props} />;
    case "pdf-protect":
      return <Lock {...props} />;
    case "pdf-unlock":
      return <LockOpen {...props} />;
    case "csv-to-excel":
      return <FileSpreadsheet {...props} />;
    case "markdown-to-pdf":
      return <FileCode2 {...props} />;
    case "images-to-gif":
      return <Film {...props} />;
    case "gif-extract":
      return <Layers {...props} />;
    case "audio-inspect":
      return <AudioWaveform {...props} />;
    case "audio-generate":
      return <Activity {...props} />;
    case "audio-edit":
      return <SlidersHorizontal {...props} />;
    case "audio-to-wav":
      return <Music {...props} />;
    case "audio-join":
      return <ListMusic {...props} />;
    case "video-edit":
      return <Clapperboard {...props} />;
    case "video-frames":
      return <Film {...props} />;
    case "video-extract-audio":
      return <FileAudio {...props} />;
    case "media-capture":
      return <Video {...props} />;
    case "zip-studio":
      return <FileArchive {...props} />;
    case "file-hasher":
      return <Fingerprint {...props} />;
    case "file-inspector":
      return <Binary {...props} />;
    case "file-crypto":
      return <Shield {...props} />;
    case "dev-json-csv":
      return <Braces {...props} />;
    case "dev-diff":
      return <FileDiff {...props} />;
    case "dev-regex":
      return <Regex {...props} />;
    case "dev-encode":
      return <Code2 {...props} />;
    case "dev-secrets":
      return <KeyRound {...props} />;
    case "dev-time-cron":
      return <Clock {...props} />;
    case "text-studio":
      return <Type {...props} />;
    case "markdown-studio":
      return <FileEdit {...props} />;
    case "color-studio":
      return <Palette {...props} />;
    case "qr-studio":
      return <QrCode {...props} />;
    case "unit-calc":
      return <Calculator {...props} />;
    case "invoice-studio":
      return <Receipt {...props} />;
    case "image-mockup":
      return <Monitor {...props} />;
    case "image-creative":
      return <Wand2 {...props} />;
    case "image-favicon":
      return <Sparkles {...props} />;
    case "dev-format-curl":
      return <Terminal {...props} />;
    case "dev-net-sys":
      return <Network {...props} />;
    case "dev-crypto-keys":
      return <KeySquare {...props} />;
    case "barcode-studio":
      return <Barcode {...props} />;
    case "time-tools":
      return <Timer {...props} />;
    case "pdf-power":
      return <FileSearch {...props} />;
    case "pdf-sign-redact":
      return <PenTool {...props} />;
    case "pdf-scanner":
      return <ScanText {...props} />;
  }
}

