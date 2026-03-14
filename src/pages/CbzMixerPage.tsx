import { useState, type ChangeEvent } from "react";
import { Link } from "react-router";
import * as zip from "@zip-js/zip-js";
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
import "./pages.css";
import { getRandomImage } from "../helper/images";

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

function revokePreviewUrls(archive: Archive) {
  archive.files.forEach((file) => URL.revokeObjectURL(file.previewUrl));
}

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

async function processCbzFile(file: File): Promise<Archive> {
  const buffer = await file.arrayBuffer();
  const blob = new Blob([buffer], {
    type: "application/octet-stream",
  });

  const zipReader = new zip.ZipReader(new zip.BlobReader(blob));
  const entries = await zipReader.getEntries();
  const images: MixerFile[] = [];

  for (const entry of entries) {
    if (!("getData" in entry)) {
      continue;
    }

    const fileContent = await entry.getData(new zip.BlobWriter());
    const ext = entry.filename.split(".").pop()?.toLowerCase();
    const firstPart = entry.filename.split(".")[0];
    const numberPart = Number.parseInt(firstPart, 10);

    if (!ext || Number.isNaN(numberPart) || numberPart >= 90000) {
      continue;
    }

    images.push({
      name: entry.filename,
      content: fileContent,
      previewUrl: URL.createObjectURL(fileContent),
      isChecked: true,
    });
  }

  await zipReader.close();

  images.sort((a, b) =>
    a.name.localeCompare(b.name, undefined, {
      numeric: true,
      sensitivity: "base",
    }),
  );

  return {
    name: file.name,
    files: images,
  };
}

export default function CbzMixerPage() {
  const [archives, setArchives] = useState<Archive[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [filename, setFilename] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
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

      const newArchives = await Promise.all(
        sortedFiles.map((file) => processCbzFile(file)),
      );

      setArchives((prevArchives) => {
        if (prevArchives.length === 0 && newArchives.length > 0) {
          setFilename(newArchives[0].name.replace(/\.cbz$/i, ""));
        }

        return [...prevArchives, ...newArchives];
      });
    } catch (error) {
      console.error("Error processing files:", error);
    } finally {
      setLoading(false);
      event.target.value = "";
    }
  }

  function toggleFileChecked(archiveIndex: number, fileIndex: number) {
    setArchives((current) =>
      current.map((archive, aIndex) => {
        if (aIndex !== archiveIndex) {
          return archive;
        }

        return {
          ...archive,
          files: archive.files.map((file, fIndex) => {
            if (fIndex !== fileIndex) {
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

  function handleRemoveArchive(archiveIndex: number) {
    setArchives((current) => {
      const archiveToRemove = current[archiveIndex];
      if (!archiveToRemove) {
        return current;
      }

      revokePreviewUrls(archiveToRemove);
      const nextArchives = current.filter((_, index) => index !== archiveIndex);

      if (nextArchives.length === 0) {
        setFilename("");
      }

      return nextArchives;
    });
  }

  async function handleSaveArchive() {
    if (!filename.trim()) {
      return;
    }

    setIsModalOpen(false);
    setLoading(true);

    try {
      const allFiles: MixerFile[] = [];
      let counter = 1;

      archives.forEach((archive) => {
        archive.files.forEach((file) => {
          const extension = file.name.split(".").pop() ?? "jpg";
          allFiles.push({
            ...file,
            name: `${String(counter).padStart(4, "0")}.${extension}`,
          });
          counter += 1;
        });
      });

      const random = await getRandomImage();
      allFiles.push({
        name: random.name,
        content: random.blob,
        previewUrl: "",
        isChecked: true,
      });

      const zipWriter = new zip.ZipWriter(
        new zip.BlobWriter("application/zip"),
      );

      for (const file of allFiles) {
        if (!file.isChecked) {
          continue;
        }

        await zipWriter.add(file.name, new zip.BlobReader(file.content));
      }

      const mergedZip = await zipWriter.close();
      saveBlob(mergedZip, `${filename.trim()}.cbz`);
    } catch (error) {
      console.error("Error saving archive:", error);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="page-container">
      <header className="page-header">
        <h1 className="page-title">CBZ Mixer</h1>
        <p className="page-subtitle">
          Junta varios archivos CBZ y organiza capitulos en un orden unico.
        </p>
      </header>

      <Spin spinning={loading} fullscreen />

      <section className="flow-card" style={{ marginBottom: 16 }}>
        <Space direction="vertical" size={12} style={{ width: "100%" }}>
          <Typography.Text type="secondary">
            Selecciona varios CBZ para inspeccionar sus paginas y elegir cuales
            incluir en el archivo final.
          </Typography.Text>
          <input
            type="file"
            accept=".cbz"
            multiple
            onChange={handleFileInputChange}
          />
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
                <Flex
                  justify="space-between"
                  align="center"
                  style={{ marginBottom: 12 }}
                >
                  <Typography.Text type="secondary">
                    Paginas: {archive.files.length}
                  </Typography.Text>
                  <Button
                    danger
                    size="small"
                    onClick={() => handleRemoveArchive(archiveIndex)}
                  >
                    Borrar archivo
                  </Button>
                </Flex>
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
                        src={<Image width={200} src={file.previewUrl} />}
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
        onOk={handleSaveArchive}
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
          Guardar
        </Button>
      </Flex>

      <nav className="page-nav">
        <Link to="/">Ir al inicio</Link>
        <Link to="/pdf-mixer">Abrir PDF Mixer</Link>
        <Link to="/images-to-cbz">Abrir Images to CBZ</Link>
      </nav>
    </main>
  );
}
