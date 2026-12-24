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
  Switch,
  Typography,
  Tag,
} from "antd";
import { formatBytes } from "../helper/format";
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type { DragEndEvent } from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import "./pages.css";

type MixerFile = {
  id: string;
  name: string;
  content: Blob;
  previewUrl: string;
  isChecked: boolean;
  size: number;
};

type Archive = {
  id: string;
  name: string;
  files: MixerFile[];
  size: number;
};

function createUniqueId(prefix: string) {
  return `${prefix}-${crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`}`;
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
  const archiveId = createUniqueId("archive");

  const files = images.map((image, index) => ({
    id: createUniqueId("file"),
    name: `${String(index + 1).padStart(4, "0")}.jpg`,
    content: new Blob([Uint8Array.from(image)], { type: "image/jpeg" }),
    previewUrl: getPreviewUrl(image),
    isChecked: true,
    size: image.byteLength,
  }));

  return {
    id: archiveId,
    name: file.name,
    files,
    size: file.size,
  };
}

function FileCard({
  file,
  archiveId,
  fileIndex,
  toggleFileChecked,
}: {
  file: MixerFile;
  archiveId: string;
  fileIndex: number;
  toggleFileChecked: (archiveId: string, fileIndex: number) => void;
}) {
  return (
    <div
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
        onChange={() => toggleFileChecked(archiveId, fileIndex)}
      />
      <Typography.Text type="secondary" style={{ fontSize: 11, marginTop: 4 }}>
        {formatBytes(file.size)}
      </Typography.Text>
    </div>
  );
}

function SortableFileCard({
  file,
  archiveId,
  fileIndex,
  orderEnabled,
  toggleFileChecked,
}: {
  file: MixerFile;
  archiveId: string;
  fileIndex: number;
  orderEnabled: boolean;
  toggleFileChecked: (archiveId: string, fileIndex: number) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: file.id,
    data: { type: "file", archiveId },
    disabled: !orderEnabled,
  });

  return (
    <div
      ref={setNodeRef}
      className="sortable-file-card"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "stretch",
        borderRadius: 8,
        border: "1px solid #e8e8e8",
        padding: 12,
        background: "#fff",
        width: 120,
        boxSizing: "border-box",
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.7 : 1,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
          marginBottom: 10,
        }}
      >
        <Typography.Text style={{ fontWeight: 600 }}>
          {String(fileIndex + 1).padStart(2, "0")} · {file.name}
        </Typography.Text>
        {orderEnabled ? (
          <span
            {...attributes}
            {...listeners}
            className="drag-handle"
            style={{
              cursor: "grab",
              padding: 8,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 6,
              background: "rgba(0,0,0,0.04)",
            }}
          >
            ⋮⋮
          </span>
        ) : null}
      </div>
      <Avatar
        shape="square"
        size={64}
        src={<Image width={200} src={file.previewUrl} alt="" />}
      />
      <Checkbox
        checked={file.isChecked}
        style={{ marginTop: 10 }}
        onChange={() => toggleFileChecked(archiveId, fileIndex)}
      />
      <Typography.Text type="secondary" style={{ fontSize: 11, marginTop: 4 }}>
        {formatBytes(file.size)}
      </Typography.Text>
    </div>
  );
}

function SortableArchiveCard({
  archive,
  orderEnabled,
  toggleFileChecked,
}: {
  archive: Archive;
  orderEnabled: boolean;
  toggleFileChecked: (archiveId: string, fileIndex: number) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: archive.id,
    data: { type: "archive" },
    disabled: !orderEnabled,
  });

  return (
    <div
      ref={setNodeRef}
      className="sortable-archive-card"
      style={{
        marginBottom: 10,
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.7 : 1,
      }}
    >
      <Collapse>
        <Collapse.Panel
          header={
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                width: "100%",
              }}
            >
              <Space>
                <Typography.Text strong>{archive.name}</Typography.Text>
                <Tag color="blue">{formatBytes(archive.size)}</Tag>
              </Space>
              {orderEnabled ? (
                <span
                  {...attributes}
                  {...listeners}
                  className="drag-handle"
                  style={{
                    cursor: "grab",
                    padding: 8,
                    borderRadius: 6,
                    background: "rgba(0,0,0,0.04)",
                  }}
                >
                  ⋮⋮
                </span>
              ) : null}
            </div>
          }
          key={archive.id}
        >
          <SortableContext
            items={archive.files.map((file) => file.id)}
            strategy={rectSortingStrategy}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 16,
                width: "100%",
                justifyContent: "flex-start",
                alignItems: "flex-start",
              }}
            >
              {archive.files.map((file, fileIndex) => (
                <SortableFileCard
                  key={file.id}
                  file={file}
                  archiveId={archive.id}
                  fileIndex={fileIndex}
                  orderEnabled={orderEnabled}
                  toggleFileChecked={toggleFileChecked}
                />
              ))}
            </div>
          </SortableContext>
        </Collapse.Panel>
      </Collapse>
    </div>
  );
}

export default function PdfToCbzPage() {
  const [archives, setArchives] = useState<Archive[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [filename, setFilename] = useState("");
  const [loading, setLoading] = useState(false);
  const [orderEnabled, setOrderEnabled] = useState(false);
  const [mergeFiles, setMergeFiles] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 150,
        tolerance: 5,
      },
    }),
  );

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

  function toggleFileChecked(archiveId: string, fileIndex: number) {
    setArchives((current) =>
      current.map((archive) => {
        if (archive.id !== archiveId) {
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

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;

    if (!over || active.id === over.id) {
      return;
    }

    const activeData = active.data.current;
    const overData = over.data.current;

    const activeType = activeData?.type as string | undefined;
    const overType = overData?.type as string | undefined;

    if (activeType === "archive") {
      if (overType !== "archive") return;
      setArchives((current) => {
        const oldIndex = current.findIndex((a) => a.id === active.id);
        const newIndex = current.findIndex((a) => a.id === over.id);
        if (oldIndex === -1 || newIndex === -1) return current;
        return arrayMove(current, oldIndex, newIndex);
      });
      return;
    }

    if (activeType === "file") {
      const activeArchiveId = activeData?.archiveId as string | undefined;
      if (!activeArchiveId) return;

      const overArchiveId =
        overType === "file"
          ? (overData?.archiveId as string | undefined)
          : overType === "archive"
            ? (over.id as string)
            : undefined;

      if (!overArchiveId || overArchiveId !== activeArchiveId) return;

      setArchives((current) =>
        current.map((archive) => {
          if (archive.id !== activeArchiveId) return archive;
          const oldIndex = archive.files.findIndex((f) => f.id === active.id);
          let newIndex = -1;
          if (overType === "file") {
            newIndex = archive.files.findIndex((f) => f.id === over.id);
          } else {
            newIndex = archive.files.length - 1;
          }
          if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return archive;
          return { ...archive, files: arrayMove(archive.files, oldIndex, newIndex) };
        }),
      );
    }
  }

  async function handleSave() {
    if (mergeFiles && !filename.trim()) return;
    setIsModalOpen(false);
    setLoading(true);

    try {
      if (mergeFiles) {
        const allFiles: MixerFile[] = [];
        let counter = 1;

        for (const archive of archives) {
          for (const file of archive.files) {
            if (!file.isChecked) continue;
            const extension = file.name.split(".").pop() ?? "jpg";
            allFiles.push({
              ...file,
              name: `${String(counter).padStart(4, "0")}.${extension}`,
            });
            counter += 1;
          }
        }

        const zipWriter = new zip.ZipWriter(new zip.BlobWriter("application/zip"));
        for (const file of allFiles) {
          await zipWriter.add(file.name, new zip.BlobReader(file.content));
        }
        const mergedZip = await zipWriter.close();
        saveBlob(mergedZip, `${filename.trim()}.cbz`);
      } else {
        // Generar un CBZ por cada PDF (archive)
        for (const archive of archives) {
          const archiveCheckedFiles = archive.files.filter((f) => f.isChecked);
          if (archiveCheckedFiles.length === 0) continue;

          const zipWriter = new zip.ZipWriter(
            new zip.BlobWriter("application/zip"),
          );
          let counter = 1;

          for (const file of archiveCheckedFiles) {
            const extension = file.name.split(".").pop() ?? "jpg";
            const newName = `${String(counter).padStart(4, "0")}.${extension}`;
            await zipWriter.add(newName, new zip.BlobReader(file.content));
            counter += 1;
          }

          const archiveZip = await zipWriter.close();
          const baseName = archive.name.replace(/\.pdf$/i, "");
          saveBlob(archiveZip, `${baseName}.cbz`);
        }
      }
    } catch (error) {
      console.error("Error saving CBZ:", error);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="page-container">
      <header className="page-header">
        <h1 className="page-title">PDF a CBZ</h1>
        <p className="page-subtitle">
          Convierte tus archivos PDF a formato CBZ (Comic Book Archive).
        </p>
      </header>
      <Spin spinning={loading} fullscreen />
      <section className="flow-card" style={{ marginBottom: 16 }}>
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
          <Typography.Text type="secondary">
            Sube uno o varios PDFs para extraer sus imágenes y generar un CBZ.
          </Typography.Text>
          <input type="file" accept=".pdf" multiple onChange={readFile} />
        </Space>
      </section>
      <section className="flow-card" style={{ marginBottom: 16 }}>
        {archives.length === 0 ? (
          <Typography.Text type="secondary">No hay archivos cargados.</Typography.Text>
        ) : (
          <>
            <Space align="center" style={{ marginBottom: 16 }}>
              <Typography.Text>Ordenar con arrastre</Typography.Text>
              <Switch checked={orderEnabled} onChange={setOrderEnabled} />
              {archives.length > 1 && (
                <>
                  <Typography.Text style={{ marginLeft: 16 }}>
                    Combinar en un solo archivo
                  </Typography.Text>
                  <Switch checked={mergeFiles} onChange={setMergeFiles} />
                </>
              )}
            </Space>
            {orderEnabled ? (
              <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={handleDragEnd}>
                <SortableContext items={archives.map((a) => a.id)} strategy={verticalListSortingStrategy}>
                  {archives.map((archive) => (
                    <SortableArchiveCard key={archive.id} archive={archive} orderEnabled={orderEnabled} toggleFileChecked={toggleFileChecked} />
                  ))}
                </SortableContext>
              </DndContext>
            ) : (
              archives.map((archive) => (
                <Collapse key={archive.id} style={{ marginBottom: 10 }}>
                  <Collapse.Panel
                    header={
                      <Space>
                        <Typography.Text strong>{archive.name}</Typography.Text>
                        <Tag color="blue">{formatBytes(archive.size)}</Tag>
                      </Space>
                    }
                    key={archive.id}
                  >
                    <Space wrap size={16}>
                      {archive.files.map((file, fileIndex) => (
                        <FileCard key={file.id} file={file} archiveId={archive.id} fileIndex={fileIndex} toggleFileChecked={toggleFileChecked} />
                      ))}
                    </Space>
                  </Collapse.Panel>
                </Collapse>
              ))
            )}
          </>
        )}
      </section>
      <Modal title="Nombre del archivo final" open={isModalOpen} onOk={handleSave} onCancel={() => setIsModalOpen(false)}>
        <Input placeholder="nombre-del-archivo" value={filename} onChange={(e) => setFilename(e.target.value)} />
      </Modal>
      <Flex justify="center" style={{ width: "100%" }}>
        <Button
          disabled={archives.length === 0 || loading}
          type="primary"
          onClick={() => {
            if (mergeFiles) {
              setIsModalOpen(true);
            } else {
              handleSave();
            }
          }}
        >
          {mergeFiles ? "Generar CBZ Combinado" : "Generar CBZs Individuales"}
        </Button>
      </Flex>
      <nav className="page-nav">
        <Link to="/">Ir al inicio</Link>
        <Link to="/cbz-to-pdf">Convertir CBZ a PDF</Link>
        <Link to="/pdf-mixer">Abrir PDF Mixer</Link>
      </nav>
    </main>
  );
}
