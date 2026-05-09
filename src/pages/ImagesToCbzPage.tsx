import { useState, type ChangeEvent } from "react";
import { Link } from "react-router";
import * as zip from "@zip-js/zip-js";
import encodeWebp from "@jsquash/webp/encode";
import { decodeToImageData } from "../helper/loadPdf";
import {
  Avatar,
  Button,
  Checkbox,
  Flex,
  Image,
  Input,
  Modal,
  Space,
  Spin,
  Switch,
  Typography,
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

function SortableFileCard({
  file,
  fileIndex,
  orderEnabled,
  toggleFileChecked,
}: {
  file: MixerFile;
  fileIndex: number;
  orderEnabled: boolean;
  toggleFileChecked: (fileIndex: number) => void;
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
    disabled: !orderEnabled,
  });

  return (
    <div
      ref={setNodeRef}
      className="sortable-file-card"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        borderRadius: 8,
        border: "1px solid #e8e8e8",
        padding: "8px 4px",
        background: "#fff",
        width: "100%",
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.7 : 1,
        position: "relative",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          width: "100%",
          padding: "0 8px",
          marginBottom: 4,
        }}
      >
        <Typography.Text type="secondary" style={{ fontSize: 10, fontWeight: 600 }}>
          {String(fileIndex + 1).padStart(2, "0")}
        </Typography.Text>
        {orderEnabled && (
          <span
            {...attributes}
            {...listeners}
            className="drag-handle"
            style={{
              cursor: "grab",
              padding: "2px 4px",
              borderRadius: 4,
              background: "rgba(0,0,0,0.04)",
              fontSize: 10,
            }}
          >
            ⋮⋮
          </span>
        )}
      </div>
      
      <Avatar
        shape="square"
        size={64}
        src={<Image src={file.previewUrl} alt="" />}
        style={{ marginBottom: 4 }}
      />

      <Flex align="center" gap={4} style={{ width: "100%", justifyContent: "center" }}>
        <Checkbox
          checked={file.isChecked}
          onChange={() => toggleFileChecked(fileIndex)}
        />
        <Typography.Text type="secondary" style={{ fontSize: 10 }}>
          {formatBytes(file.size)}
        </Typography.Text>
      </Flex>
    </div>
  );
}

export default function ImagesToCbzPage() {
  const [files, setFiles] = useState<MixerFile[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [filename, setFilename] = useState("nuevo-comic");
  const [loading, setLoading] = useState(false);
  const [orderEnabled, setOrderEnabled] = useState(false);
  const [quality, setQuality] = useState(75);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
  );

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const inputFiles = event.target.files;
    if (!inputFiles || inputFiles.length === 0) return;

    const allowedExtensions = [".jpg", ".jpeg", ".png", ".webp"];
    const newFiles = Array.from(inputFiles)
      .filter((file) => {
        const name = file.name.toLowerCase();
        return allowedExtensions.some((ext) => name.endsWith(ext));
      })
      .map((file) => ({
        id: createUniqueId("img"),
        name: file.name,
        content: file,
        previewUrl: URL.createObjectURL(file),
        isChecked: true,
        size: file.size,
      }));

    setFiles((prev) => [...prev, ...newFiles]);
    event.target.value = "";
  }

  function toggleFileChecked(index: number) {
    setFiles((current) =>
      current.map((f, i) => (i === index ? { ...f, isChecked: !f.isChecked } : f)),
    );
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    setFiles((current) => {
      const oldIndex = current.findIndex((f) => f.id === active.id);
      const newIndex = current.findIndex((f) => f.id === over.id);
      return arrayMove(current, oldIndex, newIndex);
    });
  }

  async function handleSave() {
    if (!filename.trim()) return;
    setIsModalOpen(false);
    setLoading(true);

    try {
      const zipWriter = new zip.ZipWriter(new zip.BlobWriter("application/zip"));
      const selectedFiles = files.filter((f) => f.isChecked);

      let counter = 1;
      for (const file of selectedFiles) {
        // 1. Obtener buffer
        const buffer = await file.content.arrayBuffer();
        
        // 2. Decodificar a ImageData (WASM)
        const imageData = await decodeToImageData(buffer);
        
        // 3. Codificar a WebP (WASM)
        const webpBuffer = await encodeWebp(imageData, { quality });
        
        // 4. Agregar al ZIP
        const name = `${String(counter).padStart(4, "0")}.webp`;
        await zipWriter.add(name, new zip.Uint8ArrayReader(new Uint8Array(webpBuffer)));
        counter++;
      }

      const blob = await zipWriter.close();
      saveBlob(blob, `${filename.trim()}.cbz`);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="page-container">
      <header className="page-header">
        <h1 className="page-title">Imágenes a CBZ</h1>
        <p className="page-subtitle">Convierte imágenes a un archivo CBZ optimizado en formato WebP.</p>
      </header>

      <Spin spinning={loading} fullscreen />

      <section className="flow-card" style={{ marginBottom: 16 }}>
        <Space direction="vertical" size={12} style={{ width: "100%" }}>
          <Typography.Text type="secondary">Las imágenes se convertirán a WebP automáticamente para ahorrar espacio.</Typography.Text>
          <input type="file" accept="*/*" multiple onChange={handleFileChange} />
        </Space>
      </section>

      <section className="flow-card" style={{ marginBottom: 16 }}>
        {files.length === 0 ? (
          <Typography.Text type="secondary">No hay imágenes cargadas.</Typography.Text>
        ) : (
          <>
            <Space align="center" style={{ marginBottom: 16 }}>
              <Typography.Text>Ordenar con arrastre</Typography.Text>
              <Switch checked={orderEnabled} onChange={setOrderEnabled} />
              <Typography.Text style={{ marginLeft: 16 }}>Calidad WebP: {quality}%</Typography.Text>
              <Input type="range" min="1" max="100" value={quality} onChange={(e) => setQuality(Number(e.target.value))} style={{ width: 100 }} />
            </Space>

            <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={handleDragEnd}>
              <SortableContext items={files.map((f) => f.id)} strategy={rectSortingStrategy}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(100px, 1fr))",
                    gap: 12,
                  }}
                >
                  {files.map((file, index) => (
                    <SortableFileCard
                      key={file.id}
                      file={file}
                      fileIndex={index}
                      orderEnabled={orderEnabled}
                      toggleFileChecked={toggleFileChecked}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </>
        )}
      </section>

      <Modal title="Nombre del archivo final" open={isModalOpen} onOk={handleSave} onCancel={() => setIsModalOpen(false)}>
        <Input placeholder="nombre-del-archivo" value={filename} onChange={(e) => setFilename(e.target.value)} />
      </Modal>

      <Flex justify="center">
        <Button disabled={files.length === 0 || loading} type="primary" onClick={() => setIsModalOpen(true)}>
          Generar CBZ (WebP)
        </Button>
      </Flex>

      <nav className="page-nav">
        <Link to="/">Ir al inicio</Link>
        <Link to="/images-to-pdf">Convertir Imágenes a PDF</Link>
      </nav>
    </main>
  );
}
