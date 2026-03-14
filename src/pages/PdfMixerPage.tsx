import { useState, type ChangeEvent } from "react";
import { Link } from "react-router";
import {
  Avatar,
  Button,
  Checkbox,
  Collapse,
  Flex,
  Image,
  Input,
  Modal,
  Space,
  Spin,
  Typography,
} from "antd";
import joinpdf from "../helper/loadPdf";
import "./pages.css";

type MixerFile = {
  name: string;
  content: Blob;
  previewUrl: string;
  isChecked: boolean;
};

type Archive = {
  name: string;
  files: MixerFile[];
};

function saveBlob(blobUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = filename;
  a.style.display = "none";

  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function extractJpegImages(buffer: ArrayBuffer) {
  const data = new Uint8Array(buffer);
  const images: Uint8Array[] = [];
  let i = 0;

  while (i < data.length - 1) {
    if (data[i] === 0xff && data[i + 1] === 0xd8) {
      const start = i;
      i += 2;

      while (i < data.length - 1) {
        if (data[i] === 0xff && data[i + 1] === 0xd9) {
          const end = i + 2;
          images.push(data.slice(start, end));
          i = end;
          break;
        }
        i += 1;
      }
    } else {
      i += 1;
    }
  }

  return images;
}

function getPreviewUrl(data: Uint8Array) {
  const blob = new Blob([Uint8Array.from(data)], { type: "image/jpeg" });
  return URL.createObjectURL(blob);
}

async function processPdfFile(file: File): Promise<Archive> {
  const arrayBuffer = await file.arrayBuffer();
  const images = extractJpegImages(arrayBuffer);

  const files = images.map((image, index) => ({
    name: `${String(index + 1).padStart(4, "0")}.jpg`,
    content: new Blob([Uint8Array.from(image)], { type: "image/jpeg" }),
    previewUrl: getPreviewUrl(image),
    isChecked: true,
  }));

  return {
    name: file.name,
    files,
  };
}

export default function PdfMixerPage() {
  const [archives, setArchives] = useState<Archive[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [filename, setFilename] = useState("");
  const [loading, setLoading] = useState(false);

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    if (!files || files.length === 0) {
      return;
    }

    setLoading(true);

    try {
      const sortedFiles = Array.from(files).sort((a, b) =>
        a.name.localeCompare(b.name, undefined, {
          numeric: true,
          sensitivity: "base",
        }),
      );

      if (archives.length === 0) {
        setFilename(sortedFiles[0].name.replace(/\.pdf$/i, ""));
      }

      const newArchives = await Promise.all(
        sortedFiles.map((file) => processPdfFile(file)),
      );

      setArchives((prevArchives) => [...prevArchives, ...newArchives]);
    } catch (error) {
      console.error("Error processing files:", error);
    } finally {
      setLoading(false);
      event.target.value = "";
    }
  }

  function toggleFileChecked(archiveIndex: number, fileIndex: number) {
    setArchives((current) =>
      current.map((archive, index) => {
        if (index !== archiveIndex) {
          return archive;
        }

        return {
          ...archive,
          files: archive.files.map((file, currentFileIndex) => {
            if (currentFileIndex !== fileIndex) {
              return file;
            }

            return {
              ...file,
              isChecked: !file.isChecked,
            };
          }),
        };
      }),
    );
  }

  async function handleSave() {
    if (!filename.trim()) {
      return;
    }

    setIsModalOpen(false);
    setLoading(true);

    try {
      const allFiles: MixerFile[] = [];
      let counter = 1;

      for (const archive of archives) {
        for (const file of archive.files) {
          const extension = file.name.split(".").pop() ?? "jpg";
          allFiles.push({
            ...file,
            name: `${String(counter).padStart(4, "0")}.${extension}`,
          });
          counter += 1;
        }
      }
      /*
      const randomImage = await getRandomImage();
      allFiles.push({
        name: randomImage.name,
        content: randomImage.blob,
        previewUrl: URL.createObjectURL(randomImage.blob),
        isChecked: true,
      });
*/
      const pages = allFiles
        .filter((file) => file.isChecked)
        .map((file) => file.previewUrl)
        .filter(Boolean);

      const pdf = await joinpdf(pages);
      saveBlob(pdf.blobUrl, `${filename.trim()}.pdf`);
      URL.revokeObjectURL(pdf.blobUrl);
    } catch (error) {
      console.error("Error saving PDF:", error);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="page-container">
      <header className="page-header">
        <h1 className="page-title">PDF Mixer</h1>
        <p className="page-subtitle">
          Sube varios PDFs, cambia su orden y genera un archivo final combinado.
        </p>
      </header>

      <Spin spinning={loading} fullscreen />

      <section className="flow-card" style={{ marginBottom: 16 }}>
        <Space direction="vertical" size={12} style={{ width: "100%" }}>
          <Typography.Text type="secondary">
            Selecciona varios PDFs para extraer imagenes y generar un PDF
            combinado.
          </Typography.Text>
          <input type="file" accept=".pdf" multiple onChange={readFile} />
        </Space>
      </section>

      <section className="flow-card" style={{ marginBottom: 16 }}>
        {archives.length === 0 ? (
          <Typography.Text type="secondary">
            Aun no hay archivos cargados.
          </Typography.Text>
        ) : (
          archives.map((archive, archiveIndex) => (
            <Collapse
              key={`${archive.name}-${archiveIndex}`}
              style={{ marginBottom: 10 }}
            >
              <Collapse.Panel header={archive.name} key={archiveIndex}>
                <Space wrap size={16}>
                  {archive.files.map((file, fileIndex) => (
                    <div
                      key={`${file.name}-${fileIndex}`}
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        borderRadius: 8,
                        border: "1px solid #e8e8e8",
                        padding: 8,
                        background: "#fff",
                      }}
                    >
                      <Avatar
                        shape="square"
                        size={64}
                        src={<Image width={200} src={file.previewUrl} alt="" />}
                      />
                      <Checkbox
                        checked={file.isChecked}
                        style={{ marginTop: 8 }}
                        onChange={() =>
                          toggleFileChecked(archiveIndex, fileIndex)
                        }
                      />
                    </div>
                  ))}
                </Space>
              </Collapse.Panel>
            </Collapse>
          ))
        )}
      </section>

      <Modal
        title="Nombre del archivo final"
        open={isModalOpen}
        onOk={handleSave}
        onCancel={() => setIsModalOpen(false)}
      >
        <Input
          placeholder="nombre-del-archivo"
          value={filename}
          onChange={(event) => setFilename(event.target.value)}
        />
      </Modal>

      <Flex
        gap="small"
        wrap
        justify="center"
        align="center"
        style={{ width: "100%" }}
      >
        <Button
          disabled={archives.length === 0 || loading}
          type="primary"
          onClick={() => setIsModalOpen(true)}
        >
          Guardar PDF
        </Button>
      </Flex>

      <nav className="page-nav">
        <Link to="/">Ir al inicio</Link>
        <Link to="/cbz-mixer">Abrir CBZ Mixer</Link>
        <Link to="/images-to-cbz">Abrir Images to CBZ</Link>
      </nav>
    </main>
  );
}
