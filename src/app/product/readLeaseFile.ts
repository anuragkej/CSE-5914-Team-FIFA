import { MAX_TEXT_LENGTH, MIN_TEXT_LENGTH } from "@/app/analyzeInput";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_PDF_PAGES = 100;

export function validateLeaseFile(file: Pick<File, "name" | "size">): void {
  if (!/\.(pdf|txt)$/i.test(file.name))
    throw new Error("Choose a PDF or .txt lease.");
  if (file.size === 0) throw new Error("This file is empty.");
  if (file.size > MAX_FILE_BYTES)
    throw new Error("Choose a file smaller than 10 MB.");
}

export async function readLeaseFile(
  file: File,
  password?: string,
): Promise<string> {
  validateLeaseFile(file);
  let text: string;
  if (/\.txt$/i.test(file.name)) {
    text = await file.text();
  } else {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    const task = pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      password,
    });
    try {
      const pdf = await task.promise;
      if (pdf.numPages > MAX_PDF_PAGES)
        throw new Error("Choose a PDF with at most 100 pages.");
      const pages: string[] = [];
      for (let number = 1; number <= pdf.numPages; number++) {
        const page = await pdf.getPage(number);
        const content = await page.getTextContent();
        pages.push(
          content.items
            .map((item) =>
              "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
            )
            .join(""),
        );
        if (pages.join("\n").length > MAX_TEXT_LENGTH)
          throw new Error(
            "The extracted lease exceeds 50,000 characters. Upload a shorter document.",
          );
        page.cleanup();
      }
      text = pages.join("\n\n");
    } catch (error) {
      if (error instanceof Error && error.name === "PasswordException")
        throw new Error(
          "This PDF needs a password. Enter its password and try again.",
        );
      throw error;
    } finally {
      await task.destroy();
    }
  }
  text = text.trim();
  if (text.length < MIN_TEXT_LENGTH)
    throw new Error(
      "We could not read enough text. For a scanned PDF, use OCR to create a searchable PDF, or paste the lease text.",
    );
  if (text.length > MAX_TEXT_LENGTH)
    throw new Error("Use at most 50,000 characters of lease text.");
  return text;
}
