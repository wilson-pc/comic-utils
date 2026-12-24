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
      id: createUniqueId("file"),
      name: entry.filename,
      content: fileContent,
      previewUrl: URL.createObjectURL(fileContent),
      isChecked: true,
      size: fileContent.size,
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
    id: createUniqueId("archive"),
    name: file.name,
    files: images,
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
  archiveIndex,
  toggleFileChecked,
  handleRemoveArchive,
}: {
  archive: Archive;
  archiveIndex: number;
  toggleFileChecked: (archiveId: string, fileIndex: number) => void;
  handleRemoveArchive: (archiveIndex: number) => void;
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
  archiveIndex,
  orderEnabled,
  toggleFileChecked,
  handleRemoveArchive,
}: {
  archive: Archive;
  archiveIndex: number;
  orderEnabled: boolean;
  toggleFileChecked: (archiveId: string, fileIndex: number) => void;
  handleRemoveArchive: (archiveIndex: number) => void;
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

export default function CbzMixerPage() {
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
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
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
                  {archives.map((archive, archiveIndex) => (
                    <SortableArchiveCard
                      key={archive.id}
                      archive={archive}
                      archiveIndex={archiveIndex}
                      orderEnabled={orderEnabled}
                      toggleFileChecked={toggleFileChecked}
                      handleRemoveArchive={handleRemoveArchive}
                    />
                  ))}
                </SortableContext>
              </DndContext>
            ) : (
              <>
                {archives.map((archive, archiveIndex) => (
                  <ArchiveCard
                    key={archive.id}
                    archive={archive}
                    archiveIndex={archiveIndex}
                    toggleFileChecked={toggleFileChecked}
                    handleRemoveArchive={handleRemoveArchive}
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
