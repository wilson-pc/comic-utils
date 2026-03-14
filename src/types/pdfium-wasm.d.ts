declare module "pdfium-wasm" {
  export class Pdfium {
    static init(options?: unknown): Promise<Pdfium>;

    loadDocument(data: ArrayBuffer): Promise<PdfDocument>;
  }

  export interface PdfDocument {
    getPageCount(): number;
    getPage(index: number): Promise<PdfPage>;
  }

  export interface PdfPage {
    getImages(): Promise<PdfImage[]>;
  }

  export interface PdfImage {
    width: number;
    height: number;
    getData(): Promise<Uint8Array>;
  }
}
