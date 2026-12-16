// Builds the catalog PDF in the browser and saves it as a file. Loaded only
// when the visitor clicks Download, so react-pdf (~600 KB) never slows the site.
import { Font, pdf } from "@react-pdf/renderer";
import QRCode from "qrcode";
import { createElement } from "react";
import jost400 from "@fontsource/jost/files/jost-latin-400-normal.woff?url";
import jost500 from "@fontsource/jost/files/jost-latin-500-normal.woff?url";
import jost600 from "@fontsource/jost/files/jost-latin-600-normal.woff?url";
import jost700 from "@fontsource/jost/files/jost-latin-700-normal.woff?url";
import jost800 from "@fontsource/jost/files/jost-latin-800-normal.woff?url";
import CatalogDocument from "./CatalogDocument";
import { SITE_URL, pdfFileName } from "./model";

let fontsReady = false;
const registerFonts = () => {
  if (fontsReady) return;
  Font.register({
    family: "Jost",
    fonts: [
      { src: jost400, fontWeight: 400 },
      { src: jost500, fontWeight: 500 },
      { src: jost600, fontWeight: 600 },
      { src: jost700, fontWeight: 700 },
      { src: jost800, fontWeight: 800 },
    ],
  });
  // Product names and specs must not be split with hyphens.
  Font.registerHyphenationCallback((word) => [word]);
  fontsReady = true;
};

export async function downloadCatalogPdf({ pages, contents, company, lang, year }) {
  registerFonts();
  const qr = await QRCode.toDataURL(SITE_URL, { margin: 0, width: 600 }).catch(() => "");
  const origin = window.location.origin;
  const doc = createElement(CatalogDocument, {
    pages,
    contents,
    company,
    lang,
    year,
    assets: { logo: `${origin}/logo.png`, background: `${origin}/catalog/dark.jpg`, qr },
  });
  const blob = await pdf(doc).toBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = pdfFileName(lang, year);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return blob.size;
}
