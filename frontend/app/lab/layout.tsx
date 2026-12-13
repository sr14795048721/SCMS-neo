import type { Metadata } from "next";
import { LabShell } from "../../components/lab/LabShell";
import { loadInitialMessages, resolveRequestLocale } from "../../lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const locale = resolveRequestLocale();
  const messages = await loadInitialMessages(locale, ["lab"]);
  return {
    title: messages.lab?.["meta.title"] || "SCMS Plus",
    description: messages.lab?.["meta.description"] || "SCMS Plus"
  };
}

export default function LabLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <LabShell>{children}</LabShell>;
}
