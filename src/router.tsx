import { createBrowserRouter } from "react-router";
import HomePage from "./pages/HomePage";
import PdfMixerPage from "./pages/PdfMixerPage";
import CbzMixerPage from "./pages/CbzMixerPage";
import ImagesToCbzPage from "./pages/ImagesToCbzPage";
import PdfCompresPage from "./pages/PdfCompresPage";
import CbzCompressPage from "./pages/CbzCompressPage";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <HomePage />,
  },
  {
    path: "/pdf-mixer",
    element: <PdfMixerPage />,
  },
  {
    path: "/cbz-mixer",
    element: <CbzMixerPage />,
  },
  {
    path: "/images-to-cbz",
    element: <ImagesToCbzPage />,
  },
  {
    path: "/pdf-compres",
    element: <PdfCompresPage />,
  },
  {
    path: "/cbz-compress",
    element: <CbzCompressPage />,
  },
]);
