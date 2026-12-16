// Shared by the catalog preview (src/pages/Catalog.jsx) and the PDF
// (CatalogDocument.jsx): page order, labels per language and icons, so the
// two always agree.

// Printed links and the QR code always point at production, even when the
// catalog is opened from a preview deployment.
export const SITE_URL = "https://www.imtindonesia.com";
export const SITE_LABEL = "www.imtindonesia.com";
export const PER_PAGE = 5;
export const MAX_SPEC_ROWS = 6;
export const FALLBACK_COMPANY = "PT. Indraprasta Mulia Teknik";

const TEXT = {
  id: {
    about: "Tentang Kami",
    contents: "Daftar Isi",
    catalogue: "Katalog",
    qr: "QR Code Website",
    file: "Katalog-IMT",
    title: "Katalog IMT",
  },
  en: {
    about: "About Us",
    contents: "Contents",
    catalogue: "Catalogue",
    qr: "Website QR Code",
    file: "IMT-Catalogue",
    title: "IMT Catalogue",
  },
};

export const catalogText = (lang) => TEXT[lang] || TEXT.id;

export const pdfFileName = (lang, year) => `${catalogText(lang).file}-${year}.pdf`;

// The chosen language's About text, or the other one when it is blank.
export const aboutText = (company, lang) => {
  const id = company.aboutId?.trim() || "";
  const en = company.aboutEn?.trim() || "";
  return lang === "en" ? en || id : id || en;
};

const isOthers = (c) => /other/i.test(c.id) || /^others?$/i.test(c.name.trim());

// Alphabetical with "Others" last, which gives the printed catalog's order.
const sortCategories = (categories) =>
  [...categories].sort((a, b) => isOthers(a) - isOthers(b) || a.name.localeCompare(b.name));

const chunk = (list, size) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) =>
    list.slice(i * size, i * size + size)
  );

// 5 -> 2 large + 3 small, 4 -> 2 + 2, 3 -> 3 small, 1-2 -> large.
export const rowsFor = (items) =>
  items.length >= 4 ? [items.slice(0, 2), items.slice(2)] : [items];

export function buildPages(categories, vehicles) {
  const pages = [];
  const contents = [];
  for (const category of sortCategories(categories)) {
    const items = vehicles.filter((v) => v.categoryId === category.id);
    if (!items.length) continue;
    contents.push({ category, page: pages.length + 1 });
    chunk(items, PER_PAGE).forEach((group, i) =>
      pages.push({ category, items: group, first: i === 0, number: pages.length + 1 })
    );
  }
  return { pages, contents };
}

export const specsOf = (vehicle) =>
  Object.entries(vehicle.specs || {})
    .filter(([k, val]) => k.trim() && String(val ?? "").trim())
    .slice(0, MAX_SPEC_ROWS)
    .map(([k, val]) => [k, String(val)]);

export const productUrl = (vehicle) => `${SITE_URL}/produk/${vehicle.slug}`;

// Contact icons as 24x24 stroke paths (after Lucide, ISC licence), drawn by
// both the HTML preview and the PDF.
export const ICONS = {
  mail: [
    "M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
    "M22 7l-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7",
  ],
  phone: [
    "M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z",
  ],
  globe: [
    "M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0",
    "M2 12h20",
    "M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z",
  ],
};

export const contactLines = (company) =>
  [
    company.email && { icon: "mail", text: company.email },
    (company.phone || company.whatsapp) && { icon: "phone", text: company.phone || company.whatsapp },
    { icon: "globe", text: SITE_LABEL, strong: true },
  ].filter(Boolean);
