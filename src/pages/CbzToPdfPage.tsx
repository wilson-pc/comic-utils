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

async function processCbzFile(file: File): Promise<Archive> {
  const buffer = await file.arrayBuffer();
  const blob = new Blob([buffer], { type: "application/octet-stream" });
  const zipReader = new zip.ZipReader(new zip.BlobReader(blob));
  const entries = await zipReader.getEntries();
  const images: MixerFile[] = [];

  for (const entry of entries) {
    if (!("getData" in entry)) continue;
    const fileContent = await entry.getData(new zip.BlobWriter());
    const ext = entry.filename.split(".").pop()?.toLowerCase();
    if (!ext || !["jpg", "jpeg", "png", "webp"].includes(ext)) continue;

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
  images.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));

  return {
    id: createUniqueId("archive"),
    name: file.name,
    files: images,
    size: file.size,
  };
}

function FileCard({ file, archiveId, fileIndex, toggleFileChecked }: { file: MixerFile; archiveId: string; fileIndex: number; toggleFileChecked: (archiveId: string, fileIndex: number) => void }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", borderRadius: 8, border: "1px solid #e8e8e8", padding: 8, background: "#fff" }}>
      <Avatar shape="square" size={64} src={<Image width={200} src={file.previewUrl} alt="" />} />
      <Checkbox checked={file.isChecked} style={{ marginTop: 8 }} onChange={() => toggleFileChecked(archiveId, fileIndex)} />
      <Typography.Text type="secondary" style={{ fontSize: 11, marginTop: 4 }}>
        {formatBytes(file.size)}
      </Typography.Text>
    </div>
  );
}

function SortableFileCard({ file, archiveId, fileIndex, orderEnabled, toggleFileChecked }: { file: MixerFile; archiveId: string; fileIndex: number; orderEnabled: boolean; toggleFileChecked: (archiveId: string, fileIndex: number) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: file.id, data: { type: "file", archiveId }, disabled: !orderEnabled });
  return (
    <div ref={setNodeRef} className="sortable-file-card" style={{ display: "flex", flexDirection: "column", alignItems: "stretch", borderRadius: 8, border: "1px solid #e8e8e8", padding: 12, background: "#fff", width: 120, boxSizing: "border-box", transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.7 : 1 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 10 }}>
        <Typography.Text style={{ fontWeight: 600 }}>{String(fileIndex + 1).padStart(2, "0")} · {file.name}</Typography.Text>
        {orderEnabled && <span {...attributes} {...listeners} className="drag-handle" style={{ cursor: "grab", padding: 8, borderRadius: 6, background: "rgba(0,0,0,0.04)" }}>⋮⋮</span>}
      </div>
      <Avatar shape="square" size={64} src={<Image width={200} src={file.previewUrl} alt="" />} />
      <Checkbox checked={file.isChecked} style={{ marginTop: 10 }} onChange={() => toggleFileChecked(archiveId, fileIndex)} />
      <Typography.Text type="secondary" style={{ fontSize: 11, marginTop: 4 }}>
        {formatBytes(file.size)}
      </Typography.Text>
    </div>
  );
}

function SortableArchiveCard({ archive, orderEnabled, toggleFileChecked }: { archive: Archive; orderEnabled: boolean; toggleFileChecked: (archiveId: string, fileIndex: number) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: archive.id, data: { type: "archive" }, disabled: !orderEnabled });
  return (
    <div ref={setNodeRef} className="sortable-archive-card" style={{ marginBottom: 10, transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.7 : 1 }}>
      <Collapse>
        <Collapse.Panel header={<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}><Space><Typography.Text strong>{archive.name}</Typography.Text><Tag color="blue">{formatBytes(archive.size)}</Tag></Space>{orderEnabled && <span {...attributes} {...listeners} className="drag-handle" style={{ cursor: "grab", padding: 8, borderRadius: 6, background: "rgba(0,0,0,0.04)" }}>⋮⋮</span>}</div>} key={archive.id}>
          <SortableContext items={archive.files.map((f) => f.id)} strategy={rectSortingStrategy}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 16, width: "100%", justifyContent: "flex-start", alignItems: "flex-start" }}>
              {archive.files.map((file, fileIndex) => (
                <SortableFileCard key={file.id} file={file} archiveId={archive.id} fileIndex={fileIndex} orderEnabled={orderEnabled} toggleFileChecked={toggleFileChecked} />
              ))}
            </div>
          </SortableContext>
        </Collapse.Panel>
      </Collapse>
    </div>
  );
}

export default function CbzToPdfPage() {
  const [archives, setArchives] = useState<Archive[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [filename, setFilename] = useState("");
  const [loading, setLoading] = useState(false);
  const [orderEnabled, setOrderEnabled] = useState(false);
  const [mergeFiles, setMergeFiles] = useState(false);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }));

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    if (!files || files.length === 0) return;
    setLoading(true);
    try {
      const sortedFiles = Array.from(files).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
      if (archives.length === 0) setFilename(sortedFiles[0].name.replace(/\.cbz$/i, ""));
      const newArchives = await Promise.all(sortedFiles.map((file) => processCbzFile(file)));
      setArchives((prev) => [...prev, ...newArchives]);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      event.target.value = "";
    }
  }

  function toggleFileChecked(archiveId: string, fileIndex: number) {
    setArchives((current) => current.map((a) => a.id !== archiveId ? a : { ...a, files: a.files.map((f, i) => i !== fileIndex ? f : { ...f, isChecked: !f.isChecked }) }));
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const activeData = active.data.current;
    const overData = over.data.current;
    const activeType = activeData?.type;
    const overType = overData?.type;

    if (activeType === "archive") {
      if (overType !== "archive") return;
      setArchives((current) => {
        const oldIndex = current.findIndex((a) => a.id === active.id);
        const newIndex = current.findIndex((a) => a.id === over.id);
        return arrayMove(current, oldIndex, newIndex);
      });
      return;
    }

    if (activeType === "file") {
      const activeArchiveId = activeData?.archiveId;
      const overArchiveId = overType === "file" ? overData?.archiveId : over.id;
      if (overArchiveId !== activeArchiveId) return;
      setArchives((current) => current.map((a) => a.id !== activeArchiveId ? a : { ...a, files: arrayMove(a.files, a.files.findIndex((f) => f.id === active.id), overType === "file" ? a.files.findIndex((f) => f.id === over.id) : a.files.length - 1) }));
    }
  }

  async function handleSave() {
    if (mergeFiles && !filename.trim()) return;
    setIsModalOpen(false);
    setLoading(true);
    try {
      if (mergeFiles) {
        const pages = archives
          .flatMap((a) => a.files)
          .filter((f) => f.isChecked)
          .map((f) => f.previewUrl);
        const pdf = await joinPdfSquash(pages);
        saveBlob(pdf.blobUrl, `${filename.trim()}.pdf`);
        URL.revokeObjectURL(pdf.blobUrl);
      } else {
        // Generar un PDF por cada CBZ (archive)
        for (const archive of archives) {
          const pages = archive.files
            .filter((f) => f.isChecked)
            .map((f) => f.previewUrl);
          if (pages.length === 0) continue;

          const pdf = await joinPdfSquash(pages);
          const baseName = archive.name.replace(/\.cbz$/i, "");
          saveBlob(pdf.blobUrl, `${baseName}.pdf`);
          URL.revokeObjectURL(pdf.blobUrl);
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="page-container">
      <header className="page-header">
        <h1 className="page-title">CBZ a PDF</h1>
        <p className="page-subtitle">Convierte tus archivos CBZ a formato PDF.</p>
      </header>
      <Spin spinning={loading} fullscreen />
      <section className="flow-card" style={{ marginBottom: 16 }}>
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
          <Typography.Text type="secondary">Sube uno o varios CBZ para generar un PDF.</Typography.Text>
          <input type="file" accept=".cbz" multiple onChange={readFile} />
        </Space>
      </section>
      <section className="flow-card" style={{ marginBottom: 16 }}>
        {archives.length === 0 ? <Typography.Text type="secondary">No hay archivos cargados.</Typography.Text> : (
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
                  {archives.map((a) => <SortableArchiveCard key={a.id} archive={a} orderEnabled={orderEnabled} toggleFileChecked={toggleFileChecked} />)}
                </SortableContext>
              </DndContext>
            ) : archives.map((a) => <Collapse key={a.id} style={{ marginBottom: 10 }}><Collapse.Panel header={<Space><Typography.Text strong>{a.name}</Typography.Text><Tag color="blue">{formatBytes(a.size)}</Tag></Space>} key={a.id}><Space wrap size={16}>{a.files.map((f, i) => <FileCard key={f.id} file={f} archiveId={a.id} fileIndex={i} toggleFileChecked={toggleFileChecked} />)}</Space></Collapse.Panel></Collapse>)}
          </>
        )}
      </section>
      <Modal title="Nombre del archivo final" open={isModalOpen} onOk={handleSave} onCancel={() => setIsModalOpen(false)}>
        <Input placeholder="nombre-del-archivo" value={filename} onChange={(e) => setFilename(e.target.value)} />
      </Modal>
      <Flex justify="center">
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
          {mergeFiles ? "Generar PDF Combinado" : "Generar PDFs Individuales"}
        </Button>
      </Flex>
      <nav className="page-nav">
        <Link to="/">Ir al inicio</Link>
        <Link to="/pdf-to-cbz">Convertir PDF a CBZ</Link>
        <Link to="/cbz-mixer">Abrir CBZ Mixer</Link>
      </nav>
    </main>
  );
}
