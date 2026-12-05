import type { ToolId } from "../../types/forma";
import { InvoiceStudio } from "../business/InvoiceStudio";
import { UnitFinanceStudio } from "../business/UnitFinanceStudio";
import { ColorStudio } from "../design/ColorStudio";
import { QrStudio } from "../design/QrStudio";
import { MarkdownStudio } from "../text/MarkdownStudio";
import { TextStudio } from "../text/TextStudio";
import { DiffCheckerPanel } from "./DiffCheckerPanel";
import { EncoderStudio } from "./EncoderStudio";
import { JsonCsvStudio } from "./JsonCsvStudio";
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
    case "text-studio":
      return <TextStudio />;
    case "markdown-studio":
      return <MarkdownStudio />;
    case "color-studio":
      return <ColorStudio />;
    case "qr-studio":
      return <QrStudio />;
    case "unit-calc":
      return <UnitFinanceStudio />;
    case "invoice-studio":
      return <InvoiceStudio />;
    default:
      return null;
  }
}

