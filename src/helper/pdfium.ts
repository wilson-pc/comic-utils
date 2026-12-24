import { optimizeImage } from "wasm-image-optimization";

export async function compress(
  buffer: ArrayBuffer,
  quality = 85,
): Promise<ArrayBuffer> {
  const { data: compressed } = await optimizeImage({
    image: buffer,
    format: "jpeg",
    quality: Math.min(100, Math.max(1, Math.round(quality))),
  });

  return compressed.slice().buffer;
}
