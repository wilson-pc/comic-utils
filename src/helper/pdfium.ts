import { decode, encode } from "@jsquash/jpeg";

export async function compress(buffer: ArrayBuffer, quality = 85) {
  const imageData = await decode(buffer);
  const compressed = await encode(imageData, {
    quality: quality,
  });

  return compressed;
}
