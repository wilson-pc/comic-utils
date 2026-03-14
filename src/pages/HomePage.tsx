import { Link } from "react-router";
import "./pages.css";

const tools = [
  {
    href: "/cbz-mixer",
    title: "CBZ Mixer",
    description:
      "Fusiona varios CBZ y organiza capitulos en una unica coleccion.",
  },
  {
    href: "/pdf-mixer",
    title: "PDF Mixer",
    description: "Combina y reordena multiples PDFs en un solo archivo final.",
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
