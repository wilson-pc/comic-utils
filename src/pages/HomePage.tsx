import { Link } from "react-router";
import "./pages.css";

const tools = [
  {
    href: "/cbz-mixer",
    title: "CBZ Mixer",
    description: "Fusiona varios CBZ y organiza capitulos en una unica coleccion.",
  },
  {
    href: "/pdf-mixer",
    title: "PDF Mixer",
    description: "Combina y reordena multiples PDFs en un solo archivo final.",
  },
  {
    href: "/pdf-to-cbz",
    title: "PDF a CBZ",
    description: "Convierte tus archivos PDF a formato CBZ rápidamente.",
  },
  {
    href: "/cbz-to-pdf",
    title: "CBZ a PDF",
    description: "Convierte tus archivos CBZ a documentos PDF fácilmente.",
  },
  {
    href: "/cbz-compress",
    title: "CBZ Compress",
    description: "Comprime CBZ para ahorrar espacio sin perder estructura.",
  },
  {
    href: "/pdf-compres",
    title: "PDF Compres",
    description: "Reduce el tamano de PDFs para compartirlos mas rapido.",
  },
  {
    href: "/images-to-cbz",
    title: "Imágenes a CBZ",
    description: "Crea un CBZ desde imágenes, convirtiéndolas a WebP.",
  },
  {
    href: "/images-to-pdf",
    title: "Imágenes a PDF",
    description: "Convierte una colección de imágenes en un documento PDF.",
  },
];

export default function HomePage() {
  return (
    <main className="page-container">
      <header className="page-header">
        <h1 className="page-title">Comic Utils</h1>
        <p className="page-subtitle">
          Elige una herramienta para combinar archivos de comic y documentos.
        </p>
      </header>

      <section className="tool-grid">
        {tools.map((tool) => (
          <Link key={tool.href} to={tool.href} className="tool-card">
            <h2>{tool.title}</h2>
            <p>{tool.description}</p>
          </Link>
        ))}
      </section>
    </main>
  );
}
