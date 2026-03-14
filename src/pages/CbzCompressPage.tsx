import { type ChangeEvent, useId, useRef, useState } from "react";
import { Link } from "react-router";
import * as zip from "@zip-js/zip-js";
import { blobToWebP } from "webp-converter-browser";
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
import "./pages.css";

type SelectedFile = {
  id: string;
  name: string;
  size: number;
  file: File;
};

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(
    new Blob([blob], { type: "application/vnd.comicbook+zip" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";

  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  URL.revokeObjectURL(url);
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

export default function CbzCompressPage() {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<SelectedFile[]>([]);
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
    setProgressMessage("Preparando compresion...");

    const processFile = (fileIn: SelectedFile) => {
      const { file } = fileIn;

      return new Promise<{
        name: string;
        files: { name: string; content: Blob }[];
      }>((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsArrayBuffer(file);

        reader.onload = async () => {
          try {
            const buffer = reader.result;
            const blob = new Blob([buffer as ArrayBuffer], {
              type: "application/octet-stream",
            });

            const zipFileReader = new zip.BlobReader(blob);
            const zipReader = new zip.ZipReader(zipFileReader);
            const entries = await zipReader.getEntries();
            const images: { name: string; content: Blob }[] = [];

            for (const entry of entries) {
              if (!("getData" in entry)) {
                continue;
              }

              const fileContent = await entry.getData(new zip.BlobWriter());
              const numberPart = Number.parseInt(
                entry.filename.split(".")[0],
                10,
              );
              if (!Number.isNaN(numberPart) && numberPart < 90000) {
                images.push({
                  name: entry.filename,
                  content: fileContent,
                });
              }
            }

            await zipReader.close();
            resolve({ name: file.name, files: images });
          } catch (error) {
            reject(error);
          }
        };

        reader.onerror = (error) => reject(error);
      });
    };

    try {
      const totalFiles = selectedFiles.length;

      for (let fileIndex = 0; fileIndex < totalFiles; fileIndex += 1) {
        const currentFile = selectedFiles[fileIndex];
        setProgressMessage(
          `Procesando ${fileIndex + 1}/${totalFiles}: ${currentFile.name}`,
        );

        const result = await processFile(currentFile);
        const images: { name: string; content: Blob }[] = [];
        const webpQuality = Math.min(1, Math.max(0, quality / 100));

        for (
          let imageIndex = 0;
          imageIndex < result.files.length;
          imageIndex += 1
        ) {
          const image = result.files[imageIndex];
          const webpBlob = await blobToWebP(image.content, {
            quality: webpQuality,
          });

          images.push({
            name: image.name,
            content: webpBlob,
          });

          const fileBase = (fileIndex / totalFiles) * 100;
          const fileShare = (1 / totalFiles) * 100;
          const imageProgress =
            ((imageIndex + 1) / result.files.length) * fileShare;
          setProgressPercent(
            Math.min(99, Math.round(fileBase + imageProgress)),
          );
        }

        const zipWriter = new zip.ZipWriter(
          new zip.BlobWriter("application/zip"),
        );
        await Promise.all(
          images.map((file) =>
            zipWriter.add(file.name, new zip.BlobReader(file.content)),
          ),
        );

        const compressedBlob = await zipWriter.close();
        saveBlob(
          compressedBlob,
          currentFile.name.replace(".cbz", "-compressed.cbz"),
        );
        setProgressPercent(Math.round(((fileIndex + 1) / totalFiles) * 100));
      }

      setProgressMessage("Compresion completada.");
    } catch (error) {
      console.error("Error en compresion", error);
      setProgressMessage("Ocurrio un error durante la compresion.");
    } finally {
      setIsCompressing(false);
    }
  }

  return (
    <main className="page-container">
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        <header className="page-header">
          <Typography.Title level={2} style={{ marginBottom: 4 }}>
            CBZ Compress
          </Typography.Title>
          <Typography.Text>
            Optimiza tus archivos CBZ para ahorrar espacio de almacenamiento.
          </Typography.Text>
        </header>

        <Card title="Archivos CBZ">
          <Space direction="vertical" size={12} style={{ width: "100%" }}>
            <Typography.Text type="secondary">
              Selecciona varios archivos. Solo se permiten archivos con
              extension .cbz.
            </Typography.Text>

            <input
              ref={fileInputRef}
              id={inputId}
              type="file"
              accept=".cbz"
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
              Seleccionar archivos .cbz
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
          <Space direction="vertical" size={8} style={{ width: "100%" }}>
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
          <Link to="/pdf-compres">
            <Button>Abrir PDF Compres</Button>
          </Link>
        </Flex>
      </Space>
    </main>
  );
}
