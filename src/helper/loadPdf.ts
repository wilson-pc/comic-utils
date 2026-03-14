import PDFDocument from "pdfkit/js/pdfkit.standalone";

export default async (
  pages: string[],
): Promise<{ pages: number; blobUrl: string }> => {
  return new Promise(async (resolve, reject) => {
    try {
      const doc = new PDFDocument({ autoFirstPage: false });
      const chunks: BlobPart[] = [];

      // En lugar de blob-stream, recolectamos los trozos de datos manualmente
      doc.on("data", (chunk: Uint8Array) =>
        chunks.push(Uint8Array.from(chunk)),
      );

      doc.on("end", () => {
        const blob = new Blob(chunks, { type: "application/pdf" });
        const url = URL.createObjectURL(blob);
        const range = doc.bufferedPageRange();
        resolve({ pages: range.count, blobUrl: url });
      });

      for (const imageUrl of pages) {
        const response = await fetch(imageUrl);
        const arrayBuffer = await response.arrayBuffer();

        const img = doc.openImage(arrayBuffer);
        doc.addPage({ size: [img.width, img.height] });
        doc.image(img, 0, 0);
      }

      doc.end();
    } catch (error) {
      console.error("Error:", error);
      reject(error);
    }
  });
};
