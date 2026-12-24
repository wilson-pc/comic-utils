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
import { joinPdfSquash } from "../helper/loadPdf";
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

function ArchiveCard({
  archive,
  toggleFileChecked,
}: {
  archive: Archive;
  toggleFileChecked: (archiveId: string, fileIndex: number) => void;
}) {
  return (
    <div className="sortable-archive-card" style={{ marginBottom: 10 }}>
      <Collapse>
        <Collapse.Panel
          header={
            <Space>
              <Typography.Text strong>{archive.name}</Typography.Text>
              <Tag color="blue">{formatBytes(archive.size)}</Tag>
            </Space>
          }
          key={archive.id}
        >
          <Space
            wrap
            size={16}
            style={{
              width: "100%",
              justifyContent: "flex-start",
              alignItems: "flex-start",
            }}
          >
            {archive.files.map((file, fileIndex) => (
              <FileCard
                key={file.id}
                file={file}
                archiveId={archive.id}
                fileIndex={fileIndex}
                toggleFileChecked={toggleFileChecked}
              />
            ))}
          </Space>
        </Collapse.Panel>
      </Collapse>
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

export default function PdfMixerPage() {
  const [archives, setArchives] = useState<Archive[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [filename, setFilename] = useState("");
  const [loading, setLoading] = useState(false);
  const [orderEnabled, setOrderEnabled] = useState(false);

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

    // Caso 1: Reordenar Archivos (Lista principal)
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

    // Caso 2: Reordenar Páginas (Lista secundaria dentro de un archivo)
    if (activeType === "file") {
      const activeArchiveId = activeData?.archiveId as string | undefined;
      if (!activeArchiveId) return;

      // Determinamos el archivo de destino
      const overArchiveId =
        overType === "file"
          ? (overData?.archiveId as string | undefined)
          : overType === "archive"
            ? (over.id as string)
            : undefined;

      // Solo permitimos reordenar dentro del mismo archivo
      if (!overArchiveId || overArchiveId !== activeArchiveId) {
        return;
      }

      setArchives((current) =>
        current.map((archive) => {
          if (archive.id !== activeArchiveId) {
            return archive;
          }

          const oldIndex = archive.files.findIndex((f) => f.id === active.id);
          let newIndex = -1;

          if (overType === "file") {
            newIndex = archive.files.findIndex((f) => f.id === over.id);
          } else {
            // Si es sobre el contenedor del archivo, lo movemos al final
            newIndex = archive.files.length - 1;
          }

          if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) {
            return archive;
          }

          return {
            ...archive,
            files: arrayMove(archive.files, oldIndex, newIndex),
          };
        }),
      );
    }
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

      const pdf = await joinPdfSquash(pages);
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
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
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
          <>
            <Space align="center" style={{ marginBottom: 16 }}>
              <Typography.Text>Ordenar con arrastre</Typography.Text>
              <Switch checked={orderEnabled} onChange={setOrderEnabled} />
            </Space>
            {orderEnabled ? (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCorners}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={archives.map((archive) => archive.id)}
                  strategy={verticalListSortingStrategy}
                >
                  {archives.map((archive) => (
                    <SortableArchiveCard
                      key={archive.id}
                      archive={archive}
                      orderEnabled={orderEnabled}
                      toggleFileChecked={toggleFileChecked}
                    />
                  ))}
                </SortableContext>
              </DndContext>
            ) : (
              <>
                {archives.map((archive) => (
                  <ArchiveCard
                    key={archive.id}
                    archive={archive}
                    toggleFileChecked={toggleFileChecked}
                  />
                ))}
              </>
            )}
          </>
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
