import { describe, expect, it } from "vitest";
import { checkInvoicePdf, MAX_INVOICE_PDF_BYTES } from "./invoice-pdf";

const pdfHead = new TextEncoder().encode("%PDF-1.7");

describe("checkInvoicePdf", () => {
  it("accepts a PDF within the size limit", () => {
    expect(checkInvoicePdf({ size: 1000, type: "application/pdf" }, pdfHead)).toEqual({
      ok: true,
    });
  });

  it("rejects an empty file", () => {
    expect(checkInvoicePdf({ size: 0, type: "application/pdf" }, pdfHead)).toMatchObject({
      ok: false,
    });
  });

  it("rejects a file over 5 MB", () => {
    expect(
      checkInvoicePdf({ size: MAX_INVOICE_PDF_BYTES + 1, type: "application/pdf" }, pdfHead),
    ).toEqual({ ok: false, message: "The PDF is larger than 5 MB." });
  });

  it("rejects a renamed file whose header is not a PDF", () => {
    const pngHead = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]);
    expect(checkInvoicePdf({ size: 1000, type: "application/pdf" }, pngHead)).toEqual({
      ok: false,
      message: "Only PDF files can be uploaded.",
    });
  });

  it("rejects a non-PDF content type", () => {
    expect(checkInvoicePdf({ size: 1000, type: "image/png" }, pdfHead)).toMatchObject({
      ok: false,
    });
  });
});
