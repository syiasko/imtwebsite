import { useEffect, useMemo, useRef, useState } from "react";
import { useData } from "../context/DataContext";
import InfoTip from "../components/InfoTip";
import { useT } from "../context/LanguageContext";
import { useToast } from "../context/ToastContext";
import { useLoadState } from "../components/LoadState";
import { trackEvent } from "../firebase/config";
import {
  FALLBACK_COMPANY,
  ICONS,
  SITE_URL,
  aboutText,
  buildPages,
  catalogText,
  contactLines,
  productUrl,
  rowsFor,
  specsOf,
} from "../catalog/model";
import "./catalog.css";

// The product catalog as landscape A4 sheets, built from the live product list
// (modelled on the 2023 printed "IMT Catalogue") in the language picked on the
// site. This page is the preview; "Download PDF" builds the same sheets as a
// PDF file in the browser (src/catalog/CatalogDocument.jsx) and saves it.

const SHEET_WIDTH_PX = (297 / 25.4) * 96;

// react-pdf is large; start fetching it when the visitor reaches for the button.
const loadPdfModule = () => import("../catalog/downloadPdf");

export default function Catalog() {
  const { categories, vehicles, company } = useData();
  const { t, lang } = useT();
  const toast = useToast();
  const loadState = useLoadState();
  const ready = !loadState;
  const year = new Date().getFullYear();
  const text = catalogText(lang);
  const [preparing, setPreparing] = useState(false);
  const [scale, setScale] = useState(1);
  const [qrSvg, setQrSvg] = useState("");
  const frameRef = useRef(null);

  const { pages, contents } = useMemo(
    () => buildPages(categories, vehicles),
    [categories, vehicles]
  );

  useEffect(() => {
    const previous = document.title;
    document.title = `${text.title} ${year}`;
    return () => {
      document.title = previous;
    };
  }, [text.title, year]);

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
      const { downloadCatalogPdf } = await loadPdfModule();
      await downloadCatalogPdf({ pages, contents, company, lang, year });
      trackEvent("catalog_download", { lang });
    } catch (err) {
      console.error("Catalog PDF failed:", err);
      toast.error(t("catalog.failed"));
    } finally {
      setPreparing(false);
    }
  };

  if (loadState) return <div className="container mx-auto px-4 py-12">{loadState}</div>;

  const vehiclesCount = pages.reduce((n, p) => n + p.items.length, 0);
  const about = aboutText(company, lang);

  return (
    <div className="catalog-page">
      <div className="bg-white border-b border-slate-200 print:hidden">
        <div className="container mx-auto px-4 py-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl md:text-3xl font-bold text-slate-900">
              {t("catalog.title")} {year}
            </h1>
            <InfoTip>{t("catalog.desc")}</InfoTip>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <button
              type="button"
              onClick={onDownload}
              onPointerEnter={loadPdfModule}
              onFocus={loadPdfModule}
              disabled={preparing || !vehiclesCount}
              aria-busy={preparing}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-primary-600 hover:bg-primary-700 disabled:opacity-60 text-white font-semibold"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {preparing ? t("catalog.preparing") : t("catalog.download")}
            </button>
            <p className="text-xs text-slate-600" role="status">
              {preparing && t("catalog.preparingHint")}
            </p>
          </div>
        </div>
      </div>

      <div ref={frameRef} className="container mx-auto px-4 py-8 print:p-0 print:m-0 print:max-w-none">
        {!vehiclesCount ? (
          <p className="py-12 text-center text-slate-600">{t("catalog.empty")}</p>
        ) : (
          <div className="cat-stack" style={{ zoom: scale }} lang={lang}>
            <CoverSheet />
            {about && <AboutSheet title={text.about} body={about} />}
            <ContentsSheet contents={contents} company={company} year={year} text={text} />
            {pages.map((page) => (
              <ProductSheet key={page.number} page={page} />
            ))}
            <BackSheet company={company} qrSvg={qrSvg} text={text} />
          </div>
        )}
      </div>
    </div>
  );
}

function Wordmark({ className = "" }) {
  return <span className={`cat-wordmark ${className}`}>IMT</span>;
}

function Icon({ name }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="cat-icon" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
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

// Text comes from Company Setting, in the language picked on the site.
function AboutSheet({ title, body }) {
  return (
    <section className="cat-sheet cat-dark cat-about">
      <div className="cat-about-body">
        <h2>{title}</h2>
        <p className="cat-about-text">{body}</p>
      </div>
    </section>
  );
}

function ContentsSheet({ contents, company, year, text }) {
  return (
    <section className="cat-sheet cat-contents">
      <div className="cat-contents-body">
        <h2>{text.contents}</h2>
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
        <strong>{company.name || FALLBACK_COMPANY}</strong>
        <span>
          &nbsp;{text.catalogue} {year}
        </span>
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
        {rows.map((row, i) => (
          <div key={i} className={`cat-row ${row.length <= 2 ? "cat-row-large" : "cat-row-small"}`}>
            {row.map((v) => (
              <ProductCard key={v.id} vehicle={v} />
            ))}
          </div>
        ))}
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
  const specs = specsOf(vehicle);
  return (
    <article className="cat-card">
      <div className="cat-photo">
        {vehicle.thumbs?.[0] && <img src={vehicle.thumbs[0]} alt={vehicle.name} />}
      </div>
      <a className="cat-name" href={productUrl(vehicle)}>
        {vehicle.name}
      </a>
      {specs.length > 0 && (
        <table className="cat-specs">
          <tbody>
            {specs.map(([k, val]) => (
              <tr key={k}>
                <th scope="row">{k}</th>
                <td>
                  <span>{val}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </article>
  );
}

function BackSheet({ company, qrSvg, text }) {
  return (
    <section className="cat-sheet cat-dark cat-back">
      {qrSvg && (
        <div className="cat-qr">
          <p>{text.qr}</p>
          <div className="cat-qr-code" dangerouslySetInnerHTML={{ __html: qrSvg }} />
        </div>
      )}
      <div className="cat-back-contact">
        <p className="cat-back-name">{company.name || FALLBACK_COMPANY}</p>
        {company.address && <p>{company.address}</p>}
        <p className="cat-back-line">
          {contactLines(company).map((c) => (
            <span key={c.icon} className={c.strong ? "cat-back-site" : undefined}>
              <Icon name={c.icon} />
              {c.text}
            </span>
          ))}
        </p>
      </div>
    </section>
  );
}
