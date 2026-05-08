import PDFDocument from "pdfkit/js/pdfkit.standalone";
import encodeJpeg from "@jsquash/jpeg/encode";
import decodeJpeg from "@jsquash/jpeg/decode";
import decodePng from "@jsquash/png/decode";
import decodeWebp from "@jsquash/webp/decode";

// Identifica el formato y decodifica sin usar el DOM/Canvas
export async function decodeToImageData(buffer: ArrayBuffer): Promise<ImageData> {
  const uint8 = new Uint8Array(buffer);

  // Magic numbers check
  if (uint8[0] === 0xff && uint8[1] === 0xd8) {
    return decodeJpeg(buffer);
  }
  if (
    uint8[0] === 0x89 &&
    uint8[1] === 0x50 &&
    uint8[2] === 0x4e &&
    uint8[3] === 0x47
  ) {
    return decodePng(buffer);
  }
  if (
    uint8[0] === 0x52 &&
    uint8[1] === 0x49 &&
    uint8[2] === 0x46 &&
    uint8[3] === 0x46 &&
    uint8[8] === 0x57 &&
    uint8[9] === 0x45 &&
    uint8[10] === 0x42 &&
    uint8[11] === 0x50
  ) {
    return decodeWebp(buffer);
  }

  throw new Error("Formato de imagen no reconocido o no soportado por WASM");
}

// Método original sin conversión (más rápido, pero solo soporta JPEG/PNG nativos)
export const joinpdf = async (
  pages: string[],
): Promise<{ pages: number; blobUrl: string }> => {
  return new Promise(async (resolve, reject) => {
    try {
      const doc = new PDFDocument({ autoFirstPage: false });
      const chunks: BlobPart[] = [];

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

// Método con conversión usando @jsquash (WASM puro) - SIN CANVAS
export const joinPdfSquash = async (
  pages: string[],
): Promise<{ pages: number; blobUrl: string }> => {
  return new Promise(async (resolve, reject) => {
    try {
      const doc = new PDFDocument({ autoFirstPage: false });
      const chunks: BlobPart[] = [];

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
        const buffer = await response.arrayBuffer();
        const uint8 = new Uint8Array(buffer);

        // Detectar si es JPEG o PNG
        const isJpeg = uint8[0] === 0xff && uint8[1] === 0xd8;
        const isPng =
          uint8[0] === 0x89 &&
          uint8[1] === 0x50 &&
          uint8[2] === 0x4e &&
          uint8[3] === 0x47;

        let img;
        try {
          if (isJpeg || isPng) {
            // Intentar usar el archivo original directamente (sin pérdida y más rápido)
            img = doc.openImage(buffer);
          } else {
            // No es JPEG/PNG nativo (ej: WebP), forzar conversión
            throw new Error("Formato no nativo");
          }
        } catch (e) {
          // Si falla o no es nativo, decodificar y recodificar con WASM
          const imageData = await decodeToImageData(buffer);
          const jpegBuffer = await encodeJpeg(imageData);
          img = doc.openImage(jpegBuffer);
        }

        doc.addPage({ size: [img.width, img.height] });
        doc.image(img, 0, 0);
      }

      doc.end();
    } catch (error) {
      console.error("Error en joinPdfSquash:", error);
      reject(error);
    }
  });
};

// Mantenemos joinPdfConvert (Canvas) como fallback por si acaso
export const joinPdfConvert = async (
  pages: string[],
): Promise<{ pages: number; blobUrl: string }> => {
  return new Promise(async (resolve, reject) => {
    try {
      const doc = new PDFDocument({ autoFirstPage: false });
      const chunks: BlobPart[] = [];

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
        const arrayBuffer = await new Promise<ArrayBuffer>((res, rej) => {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.onload = () => {
            const canvas = document.createElement("canvas");
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext("2d");
            if (!ctx) return rej(new Error("Canvas context error"));
            ctx.drawImage(img, 0, 0);
            canvas.toBlob(
              (blob) => {
                if (blob) blob.arrayBuffer().then(res).catch(rej);
                else rej(new Error("Blob error"));
              },
              "image/jpeg",
              0.9,
            );
          };
          img.onerror = () => rej(new Error("Error loading image: " + imageUrl));
          img.src = imageUrl;
        });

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

export default joinpdf;
