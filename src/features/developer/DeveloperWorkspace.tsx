import type { ToolId } from "../../types/forma";
import { InvoiceStudio } from "../business/InvoiceStudio";
import { TimeToolsStudio } from "../business/TimeToolsStudio";
import { UnitFinanceStudio } from "../business/UnitFinanceStudio";
import { BarcodeStudio } from "../design/BarcodeStudio";
import { ColorStudio } from "../design/ColorStudio";
import { QrStudio } from "../design/QrStudio";
import { CreativeImageStudio } from "../images/CreativeImageStudio";
import { FaviconStudio } from "../images/FaviconStudio";
import { IdPhotoStudio } from "../images/IdPhotoStudio";
import { MockupStudio } from "../images/MockupStudio";
import { SubtitleStudio } from "../media/SubtitleStudio";
import { DocumentScannerStudio } from "../pdf/DocumentScannerStudio";
import { PdfPowerStudio } from "../pdf/PdfPowerStudio";
import { PdfSignRedactStudio } from "../pdf/PdfSignRedactStudio";
import { MarkdownStudio } from "../text/MarkdownStudio";
import { TextStudio } from "../text/TextStudio";
import { CodeCurlStudio } from "./CodeCurlStudio";
import { CryptoKeysStudio } from "./CryptoKeysStudio";
import { DiffCheckerPanel } from "./DiffCheckerPanel";
import { EncoderStudio } from "./EncoderStudio";
import { JsonCsvStudio } from "./JsonCsvStudio";
import { NetSysStudio } from "./NetSysStudio";
import { RegexTesterPanel } from "./RegexTesterPanel";
import { SecretsStudio } from "./SecretsStudio";
import { TimeCronPanel } from "./TimeCronPanel";

export function DeveloperWorkspace({ tool }: { tool: ToolId }) {
  switch (tool) {
    case "dev-json-csv":
      return <JsonCsvStudio />;
    case "dev-diff":
      return <DiffCheckerPanel />;
    case "dev-regex":
      return <RegexTesterPanel />;
    case "dev-encode":
      return <EncoderStudio />;
    case "dev-secrets":
      return <SecretsStudio />;
    case "dev-time-cron":
      return <TimeCronPanel />;
    case "dev-format-curl":
      return <CodeCurlStudio />;
    case "dev-net-sys":
      return <NetSysStudio />;
    case "dev-crypto-keys":
      return <CryptoKeysStudio />;
    case "text-studio":
      return <TextStudio />;
    case "markdown-studio":
      return <MarkdownStudio />;
    case "color-studio":
      return <ColorStudio />;
    case "qr-studio":
      return <QrStudio />;
    case "barcode-studio":
      return <BarcodeStudio />;
    case "unit-calc":
      return <UnitFinanceStudio />;
    case "invoice-studio":
      return <InvoiceStudio />;
    case "time-tools":
      return <TimeToolsStudio />;
    case "image-mockup":
      return <MockupStudio />;
    case "image-creative":
      return <CreativeImageStudio />;
    case "image-favicon":
      return <FaviconStudio />;
    case "image-id-photo":
      return <IdPhotoStudio />;
    case "subtitle-studio":
      return <SubtitleStudio />;
    case "pdf-power":
      return <PdfPowerStudio />;
    case "pdf-sign-redact":
      return <PdfSignRedactStudio />;
    case "pdf-scanner":
      return <DocumentScannerStudio />;
    default:
      return null;
  }
}

