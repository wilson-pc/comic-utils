import { type ChangeEvent, useId, useRef, useState } from "react";
import { Link } from "react-router";
import {
  Button,
  Card,
  Flex,
  List,
  Progress,
  Slider,
  Space,
  Typography,
} from "antd";
import joinpdf from "../helper/loadPdf";
import "./pages.css";

import { compress } from "../helper/pdfium";

type SelectedPdf = {
  id: string;
  name: string;
  size: number;
  file: File;
};
function saveBlob(blob: string, filename: string) {
  const a = document.createElement("a");
  a.href = blob;
  a.download = filename;
  a.style.display = "none";

  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
function extractJpegImages(buffer: ArrayBuffer): Uint8Array<ArrayBufferLike>[] {
  const data = new Uint8Array(buffer);
  const images: Uint8Array[] = [];

  let i = 0;

  while (i < data.length - 1) {
    // detectar inicio JPEG
    if (data[i] === 0xff && data[i + 1] === 0xd8) {
      const start = i;
      i += 2;

      while (i < data.length - 1) {
        // detectar fin JPEG
        if (data[i] === 0xff && data[i + 1] === 0xd9) {
          const end = i + 2;
          images.push(data.slice(start, end));
          i = end;
          break;
        }
        i++;
      }
    } else {
      i++;
    }
  }

  return images;
}
function toArrayBuffer(data: Uint8Array) {
  return data.buffer.slice(
    data.byteOffset,
    data.byteOffset + data.byteLength,
  ) as ArrayBuffer;
}

function formatFileSize(sizeInBytes: number) {
  if (sizeInBytes < 1024) {
    return `${sizeInBytes} B`;
  }

  const units = ["KB", "MB", "GB", "TB"];
  let size = sizeInBytes / 1024;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }

  return `${size.toFixed(1)} ${units[unitIndex]}`;
}

export default function PdfCompresPage() {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<SelectedPdf[]>([]);
  const [quality, setQuality] = useState(60);
  const [isCompressing, setIsCompressing] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressMessage, setProgressMessage] = useState("");

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []).map((file, index) => ({
      id: `${file.name}-${file.lastModified}-${file.size}-${index}`,
      name: file.name,
      size: file.size,
      file,
    }));
    setSelectedFiles(files);
  }

  function handleRemoveFile(fileId: string) {
    setSelectedFiles((currentFiles) =>
      currentFiles.filter((file) => file.id !== fileId),
    );
  }

  function handleOpenFilePicker() {
    if (!fileInputRef.current) {
      return;
    }

    fileInputRef.current.value = "";
    fileInputRef.current.click();
  }

  async function handleStartCompression() {
    if (selectedFiles.length === 0 || isCompressing) {
      return;
    }

    setIsCompressing(true);
    setProgressPercent(0);
    setProgressMessage("Preparando compresion PDF...");

    try {
      const totalFiles = selectedFiles.length;

      for (let fileIndex = 0; fileIndex < totalFiles; fileIndex += 1) {
        const currentFile = selectedFiles[fileIndex];
        const fileBase = (fileIndex / totalFiles) * 100;
        const fileShare = (1 / totalFiles) * 100;

        setProgressMessage(
          `Leyendo ${fileIndex + 1}/${totalFiles}: ${currentFile.name}`,
        );

        const arrayBuffer = await currentFile.file.arrayBuffer();
        const images = extractJpegImages(arrayBuffer);
        const blobUrls: string[] = [];

        if (images.length === 0) {
          setProgressPercent(Math.round(fileBase + fileShare));
          setProgressMessage(
            `Sin imagenes JPEG en ${currentFile.name}. Archivo omitido.`,
          );
          continue;
        }

        const parallelLimit = Math.min(4, images.length);
        let nextIndex = 0;
        let completedImages = 0;
        const orderedBlobUrls = new Array<string>(images.length);

        const workers = Array.from({ length: parallelLimit }, () =>
          (async () => {
            while (true) {
              const imageIndex = nextIndex;
              nextIndex += 1;

              if (imageIndex >= images.length) {
                return;
              }

              const element = images[imageIndex];
              const compressedBytes = await compress(
                toArrayBuffer(element),
                quality,
              );
              const blob = new Blob([compressedBytes], { type: "image/jpeg" });
              orderedBlobUrls[imageIndex] = URL.createObjectURL(blob);

              completedImages += 1;
              setProgressMessage(
                `Comprimiendo ${currentFile.name}: imagen ${completedImages}/${images.length}`,
              );

              const imageProgress =
                (completedImages / images.length) * fileShare;
              setProgressPercent(
                Math.min(99, Math.round(fileBase + imageProgress)),
              );
            }
          })(),
        );

        await Promise.all(workers);
        blobUrls.push(...orderedBlobUrls);

        setProgressMessage(`Generando PDF: ${currentFile.name}`);
        const pdf = await joinpdf(blobUrls);
        saveBlob(
          pdf.blobUrl,
          currentFile.name.replace(/\.pdf$/i, "-compressed.pdf"),
        );

        // Evita fugas de memoria de URLs temporales.
        blobUrls.forEach((url) => URL.revokeObjectURL(url));
        URL.revokeObjectURL(pdf.blobUrl);

        setProgressPercent(Math.round(fileBase + fileShare));
        setProgressMessage(
          `Completado ${fileIndex + 1}/${totalFiles}: ${currentFile.name}`,
        );
      }

      setProgressPercent(100);
      setProgressMessage("Compresion PDF completada.");
    } catch (error) {
      console.error("Error en compresion PDF", error);
      setProgressMessage("Ocurrio un error durante la compresion PDF.");
    } finally {
      setIsCompressing(false);
    }
  }

  return (
    <main className="page-container">
      <Space orientation="vertical" size={16} style={{ width: "100%" }}>
        <Card title="Archivos PDF">
          <Space orientation="vertical" size={12} style={{ width: "100%" }}>
            <Typography.Text type="secondary">
              Selecciona varios archivos. Solo se permiten archivos con
              extension .pdf.
            </Typography.Text>

            <input
              ref={fileInputRef}
              id={inputId}
              type="file"
              accept=".pdf,application/pdf"
              multiple
              onChange={handleFileChange}
              style={{ display: "none" }}
            />

            <Button
              type="primary"
              size="large"
              block
              onClick={handleOpenFilePicker}
            >
              Seleccionar archivos .pdf
            </Button>

            {selectedFiles.length > 0 ? (
              <List
                bordered
                dataSource={selectedFiles}
                style={{ borderRadius: 12 }}
                renderItem={(file) => (
                  <List.Item
                    actions={[
                      <Button
                        key={`remove-${file.id}`}
                        danger
                        onClick={() => handleRemoveFile(file.id)}
                      >
                        Borrar
                      </Button>,
                    ]}
                  >
                    <List.Item.Meta
                      title={file.name}
                      description={formatFileSize(file.size)}
                    />
                  </List.Item>
                )}
              />
            ) : (
              <Typography.Text type="secondary">
                No hay archivos seleccionados.
              </Typography.Text>
            )}
          </Space>
        </Card>

        <Card
          title="Calidad"
          extra={<Typography.Text strong>{quality}%</Typography.Text>}
        >
          <Space orientation="vertical" size={8} style={{ width: "100%" }}>
            <Typography.Text type="secondary">
              Elige entre 1 y 100 la calidad de imagen final.
            </Typography.Text>
            <Slider
              min={1}
              max={100}
              value={quality}
              onChange={(value) => setQuality(Number(value))}
              tooltip={{ formatter: (value) => `${value}%` }}
            />
            <Flex justify="space-between">
              <Typography.Text type="secondary">
                1 - Peor calidad
              </Typography.Text>
              <Typography.Text type="secondary">
                100 - Mejor calidad
              </Typography.Text>
            </Flex>
          </Space>
        </Card>

        <Card title="Ejecutar">
          <Space orientation="vertical" size={12} style={{ width: "100%" }}>
            <Typography.Text type="secondary">
              Inicia la compresion con los archivos y calidad seleccionados.
            </Typography.Text>

            <Button
              type="primary"
              size="large"
              onClick={handleStartCompression}
              loading={isCompressing}
              disabled={selectedFiles.length === 0 || isCompressing}
              block
            >
              {isCompressing ? "Comprimiendo..." : "Empezar compresion"}
            </Button>

            {(isCompressing || progressPercent > 0) && (
              <Space orientation="vertical" size={4} style={{ width: "100%" }}>
                <Progress
                  percent={progressPercent}
                  status={isCompressing ? "active" : "normal"}
                />
                <Typography.Text type="secondary">
                  {progressMessage} {progressPercent}%
                </Typography.Text>
              </Space>
            )}
          </Space>
        </Card>

        <Flex gap={12} wrap>
          <Link to="/">
            <Button>Ir al inicio</Button>
          </Link>
          <Link to="/cbz-compress">
            <Button>Abrir CBZ Compress</Button>
          </Link>
        </Flex>
      </Space>
    </main>
  );
}
