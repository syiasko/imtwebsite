import { useEffect, useMemo, useRef, useState } from "react";
import { useData } from "../context/DataContext";
import { useT } from "../context/LanguageContext";
import { useLoadState } from "../components/LoadState";
import { trackEvent } from "../firebase/config";
import "./catalog.css";

// The product catalog, laid out as landscape A4 sheets from the live product
// list (modelled on the 2023 printed "IMT Catalogue"). The page is the
// preview; "Download PDF" opens the browser's print dialog, where the visitor
// saves it as PDF. Nothing is uploaded: a product added in the panel shows up
// here on the next visit.

// Printed links and the QR code always point at production, even when the
// catalog is opened from a preview deployment.
const SITE_URL = "https://www.imtindonesia.com";
const SITE_LABEL = "www.imtindonesia.com";
const SHEET_WIDTH_PX = (297 / 25.4) * 96;
const PER_PAGE = 5;
const MAX_SPEC_ROWS = 6;

const isOthers = (c) => /other/i.test(c.id) || /^others?$/i.test(c.name.trim());

// Alphabetical with "Others" last, which gives the printed catalog's order.
const sortCategories = (categories) =>
  [...categories].sort(
    (a, b) => isOthers(a) - isOthers(b) || a.name.localeCompare(b.name)
  );

const chunk = (list, size) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) =>
    list.slice(i * size, i * size + size)
  );

// 5 -> 2 large + 3 small, 4 -> 2 + 2, 3 -> 3 small, 1-2 -> large.
const rowsFor = (items) => {
  if (items.length === 5) return [items.slice(0, 2), items.slice(2)];
  if (items.length === 4) return [items.slice(0, 2), items.slice(2)];
  return [items];
};

function buildPages(categories, vehicles) {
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

const waitForImages = (root) =>
  Promise.all(
    [...root.querySelectorAll("img")].map((img) =>
      img.complete
        ? null
        : new Promise((resolve) => {
            img.addEventListener("load", resolve, { once: true });
            img.addEventListener("error", resolve, { once: true });
          })
    )
  );

export default function Catalog() {
  const { categories, vehicles, company } = useData();
  const { t } = useT();
  const loadState = useLoadState();
  const ready = !loadState;
  const year = new Date().getFullYear();
  const [preparing, setPreparing] = useState(false);
  const [scale, setScale] = useState(1);
  const [qrSvg, setQrSvg] = useState("");
  const frameRef = useRef(null);
  const stackRef = useRef(null);

  const { pages, contents } = useMemo(
    () => buildPages(categories, vehicles),
    [categories, vehicles]
  );

  // Chrome and Safari name the saved PDF after the document title.
  useEffect(() => {
    const previous = document.title;
    document.title = `IMT Catalogue ${year}`;
    return () => {
      document.title = previous;
    };
  }, [year]);

  useEffect(() => {
    import("qrcode")
      .then((QRCode) => QRCode.toString(SITE_URL, { type: "svg", margin: 0 }))
      .then(setQrSvg)
      .catch(() => setQrSvg(""));
  }, []);

  // Sheets keep their real A4 size and are zoomed down to fit narrow screens.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return undefined;
    const observer = new ResizeObserver(([entry]) =>
      setScale(Math.min(1, entry.contentRect.width / SHEET_WIDTH_PX))
    );
    observer.observe(frame);
    return () => observer.disconnect();
  }, [ready]);

  const onDownload = async () => {
    setPreparing(true);
    try {
      await Promise.all([waitForImages(stackRef.current), document.fonts?.ready]);
    } finally {
      setPreparing(false);
    }
    trackEvent("catalog_download");
    window.print();
  };

  if (loadState) return <div className="container mx-auto px-4 py-12">{loadState}</div>;

  const vehiclesCount = pages.reduce((n, p) => n + p.items.length, 0);

  return (
    <div className="catalog-page">
      <div className="bg-white border-b border-slate-200 print:hidden">
        <div className="container mx-auto px-4 py-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-slate-900">
              {t("catalog.title")} {year}
            </h1>
            <p className="mt-1 text-slate-600 max-w-2xl">{t("catalog.desc")}</p>
          </div>
          <div className="flex flex-col items-start md:items-end gap-1.5">
            <button
              type="button"
              onClick={onDownload}
              disabled={preparing || !vehiclesCount}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-primary-600 hover:bg-primary-700 disabled:opacity-60 text-white font-semibold"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {preparing ? t("catalog.preparing") : t("catalog.download")}
            </button>
            <p className="text-xs text-slate-600">{t("catalog.hint")}</p>
          </div>
        </div>
      </div>

      <div ref={frameRef} className="container mx-auto px-4 py-8 print:p-0 print:m-0 print:max-w-none">
        {!vehiclesCount ? (
          <p className="py-12 text-center text-slate-600">{t("catalog.empty")}</p>
        ) : (
          <div ref={stackRef} className="cat-stack" style={{ zoom: scale }}>
            <CoverSheet />
            {(company.aboutId?.trim() || company.aboutEn?.trim()) && <AboutSheet company={company} />}
            <ContentsSheet contents={contents} company={company} year={year} />
            {pages.map((page) => (
              <ProductSheet key={page.number} page={page} />
            ))}
            <BackSheet company={company} qrSvg={qrSvg} />
          </div>
        )}
      </div>
    </div>
  );
}

function Wordmark({ className = "" }) {
  return <span className={`cat-wordmark ${className}`}>IMT</span>;
}

function CoverSheet() {
  return (
    <section className="cat-sheet cat-dark cat-cover">
      <img src="/logo.png" alt="" className="cat-cover-emblem" />
      <Wordmark className="cat-cover-wordmark" />
      <p className="cat-cover-sub">Special Vehicle Manufacturer</p>
    </section>
  );
}

// Text comes from Company Setting; a blank field leaves its paragraph out.
function AboutSheet({ company }) {
  return (
    <section className="cat-sheet cat-dark cat-about">
      <div className="cat-about-body">
        <h2>Tentang Kami</h2>
        <p className="cat-about-en-title">About Us</p>
        {company.aboutId?.trim() && <p className="cat-about-id">{company.aboutId.trim()}</p>}
        {company.aboutEn?.trim() && <p className="cat-about-en">{company.aboutEn.trim()}</p>}
      </div>
    </section>
  );
}

function ContentsSheet({ contents, company, year }) {
  return (
    <section className="cat-sheet cat-contents">
      <div className="cat-contents-body">
        <h2>Contents</h2>
        <ol>
          {contents.map(({ category, page }) => (
            <li key={category.id}>
              <a href={`#cat-${category.id}`}>
                <span>{category.name}</span>
                <span className="cat-contents-page">{page}</span>
              </a>
            </li>
          ))}
        </ol>
        <img src="/logo.png" alt="" className="cat-contents-emblem" />
      </div>
      <footer className="cat-band cat-band-center">
        <Wordmark />
        <span className="cat-band-sep">|</span>
        <strong>{company.name || "PT. Indraprasta Mulia Teknik"}</strong>
        <span>&nbsp;Catalogue {year}</span>
      </footer>
    </section>
  );
}

function ProductSheet({ page }) {
  const { category, items, first, number } = page;
  const side = number % 2 ? "left" : "right";
  const rows = rowsFor(items);
  return (
    <section
      className={`cat-sheet cat-products cat-${side}`}
      id={first ? `cat-${category.id}` : undefined}
    >
      <header className="cat-pill">{category.name}</header>
      <div className={`cat-rows ${rows.length === 1 ? "cat-rows-single" : ""}`}>
        {rows.map((row, i) => {
          const large = row.length <= 2;
          return (
            <div key={i} className={`cat-row ${large ? "cat-row-large" : "cat-row-small"}`}>
              {row.map((v) => (
                <ProductCard key={v.id} vehicle={v} />
              ))}
            </div>
          );
        })}
      </div>
      <footer className="cat-band">
        <Wordmark />
        <span className="cat-band-sep">|</span>
        <span>{number}</span>
      </footer>
    </section>
  );
}

function ProductCard({ vehicle }) {
  const specs = Object.entries(vehicle.specs || {})
    .filter(([k, val]) => k.trim() && String(val ?? "").trim())
    .slice(0, MAX_SPEC_ROWS);
  return (
    <article className="cat-card">
      <div className="cat-photo">
        {vehicle.thumbs?.[0] && <img src={vehicle.thumbs[0]} alt={vehicle.name} />}
      </div>
      <a className="cat-name" href={`${SITE_URL}/produk/${vehicle.slug}`}>
        {vehicle.name}
      </a>
      {specs.length > 0 && (
        <table className="cat-specs">
          <tbody>
            {specs.map(([k, val]) => (
              <tr key={k}>
                <th scope="row">{k}</th>
                <td>
                  <span>{String(val)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </article>
  );
}

function BackSheet({ company, qrSvg }) {
  const phone = company.phone || company.whatsapp;
  return (
    <section className="cat-sheet cat-dark cat-back">
      {qrSvg && (
        <div className="cat-qr">
          <p>Website QR Code</p>
          <div className="cat-qr-code" dangerouslySetInnerHTML={{ __html: qrSvg }} />
        </div>
      )}
      <div className="cat-back-contact">
        <p className="cat-back-name">{company.name || "PT. Indraprasta Mulia Teknik"}</p>
        {company.address && <p>{company.address}</p>}
        <p className="cat-back-line">
          {company.email && (
            <span>
              <b>e.</b> {company.email}
            </span>
          )}
          {phone && (
            <span>
              <b>t.</b> {phone}
            </span>
          )}
          <span className="cat-back-site">{SITE_LABEL}</span>
        </p>
      </div>
    </section>
  );
}
