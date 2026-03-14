import { Link } from "react-router";
import "./pages.css";

export default function ImagesToCbzPage() {
  return (
    <main className="page-container">
      <header className="page-header">
        <h1 className="page-title">Images to CBZ</h1>
        <p className="page-subtitle">
          Toma un set de imagenes, ordenalas y exportalas como archivo CBZ.
        </p>
      </header>

      <section className="flow-card">
        <h2>Flujo sugerido</h2>
        <ol>
          <li>Selecciona imagenes JPG, PNG o WEBP.</li>
          <li>Reordena las paginas con drag and drop.</li>
          <li>Genera el archivo CBZ y descargalo.</li>
        </ol>
      </section>

      <nav className="page-nav">
        <Link to="/">Ir al inicio</Link>
        <Link to="/pdf-mixer">Abrir PDF Mixer</Link>
        <Link to="/cbz-mixer">Abrir CBZ Mixer</Link>
      </nav>
    </main>
  );
}
