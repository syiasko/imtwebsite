import { Document, Image, Link, Page, Path, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import {
  FALLBACK_COMPANY,
  ICONS,
  aboutText,
  catalogText,
  contactLines,
  productUrl,
  rowsFor,
  specsOf,
} from "./model";

// The downloadable PDF: the same sheets as the preview (src/pages/catalog.css),
// drawn with react-pdf so the browser saves a real file. Sizes in mm match the
// stylesheet; keep the two in step when changing the layout.

const mm = (n) => n * (72 / 25.4);
const C = {
  ink: "#1d1d1f",
  espresso: "#463831",
  blue: "#00428f",
  amber: "#feae00",
  rowA: "#ebebeb",
  rowB: "#f7f7f7",
};

const ROW_GAP = mm(4);
const ROWS_TOP = mm(22);
const ROWS_BOTTOM = mm(15);
const ROW_HEIGHT = (mm(210) - ROWS_TOP - ROWS_BOTTOM - ROW_GAP) / 2;
const PHOTO_HEIGHT = mm(50);

const s = StyleSheet.create({
  page: { fontFamily: "Jost", color: C.ink, backgroundColor: "#ffffff" },
  bg: { position: "absolute", top: 0, left: 0, width: mm(297), height: mm(210) },
  wordmark: { fontWeight: 800, letterSpacing: 0.4 },

  cover: { flex: 1, alignItems: "center", justifyContent: "center", color: "#ffffff" },
  coverEmblem: { width: mm(34), height: mm(34) },
  coverWordmark: { marginTop: mm(1), fontSize: 66, lineHeight: 1, color: C.amber, fontWeight: 800 },
  coverSub: { marginTop: mm(1.5), fontSize: 9.5, fontWeight: 500, letterSpacing: 2.1, textTransform: "uppercase" },

  about: { flex: 1, justifyContent: "flex-end", paddingHorizontal: mm(28), paddingBottom: mm(22), color: "#ffffff", textAlign: "center" },
  aboutTitle: { fontSize: 15, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase", marginBottom: mm(5) },
  aboutBody: { fontSize: 10, fontWeight: 500, lineHeight: 1.6, letterSpacing: 0.2 },

  contents: { position: "absolute", top: 0, left: 0, right: 0, bottom: mm(11), alignItems: "center", justifyContent: "center" },
  contentsTitle: { fontSize: 15, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase", color: C.blue, marginBottom: mm(6) },
  contentsRow: { width: mm(95), flexDirection: "row", justifyContent: "space-between", paddingVertical: mm(1.2), fontSize: 9.5, fontWeight: 500, textTransform: "uppercase", color: C.ink, textDecoration: "none" },
  contentsEmblem: { width: mm(26), height: mm(26), marginTop: mm(16) },

  band: { position: "absolute", left: 0, right: 0, bottom: 0, height: mm(11), paddingHorizontal: mm(14), flexDirection: "row", alignItems: "center", backgroundColor: C.blue, color: "#ffffff", fontSize: 8.5, textTransform: "uppercase" },
  bandWordmark: { fontSize: 13, marginHorizontal: mm(1) },
  bandSep: { marginHorizontal: mm(2), opacity: 0.8 },

  pill: { position: "absolute", top: mm(7), paddingVertical: mm(2.4), backgroundColor: C.espresso, color: "#ffffff", fontSize: 15, fontWeight: 600, letterSpacing: 0.75, textTransform: "uppercase" },
  pillLeft: { left: 0, paddingLeft: mm(14), paddingRight: mm(12), borderTopRightRadius: mm(6), borderBottomRightRadius: mm(6) },
  pillRight: { right: 0, paddingLeft: mm(12), paddingRight: mm(14), borderTopLeftRadius: mm(6), borderBottomLeftRadius: mm(6) },

  rows: { position: "absolute", top: ROWS_TOP, bottom: ROWS_BOTTOM, left: mm(14), right: mm(14), justifyContent: "space-between" },
  rowsSingle: { justifyContent: "center", paddingBottom: mm(6) },
  row: { height: ROW_HEIGHT, flexDirection: "row", justifyContent: "space-around" },

  card: { alignItems: "center" },
  photo: { height: PHOTO_HEIGHT, width: "100%", justifyContent: "flex-end", alignItems: "center", paddingBottom: mm(1.5) },
  photoImg: { maxWidth: "100%", maxHeight: "100%", objectFit: "contain" },
  name: { width: "100%", paddingVertical: mm(1.4), paddingHorizontal: mm(2), backgroundColor: C.espresso, color: "#ffffff", fontSize: 8, fontWeight: 600, letterSpacing: 1, textAlign: "center", textTransform: "uppercase", textDecoration: "none" },
  specRow: { flexDirection: "row", fontSize: 7.5, lineHeight: 1.3 },
  specKey: { width: "36%", paddingVertical: mm(0.7), paddingHorizontal: mm(2), fontWeight: 500 },
  specVal: { flex: 1, paddingVertical: mm(0.7), paddingHorizontal: mm(2), borderLeftWidth: mm(0.6), borderLeftColor: "#ffffff" },

  qr: { position: "absolute", top: mm(14), right: mm(14), alignItems: "center", color: "#ffffff", fontSize: 6.5, letterSpacing: 0.5, textTransform: "uppercase" },
  qrBox: { marginTop: mm(1.5), width: mm(26), height: mm(26), padding: mm(2), backgroundColor: "#ffffff" },
  backContact: { position: "absolute", left: 0, right: 0, bottom: mm(9), alignItems: "center", color: "#ffffff", fontSize: 8, lineHeight: 1.6 },
  backName: { fontSize: 10, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase" },
  backLine: { flexDirection: "row", justifyContent: "center", marginTop: mm(0.5) },
  backItem: { flexDirection: "row", alignItems: "center", marginHorizontal: mm(3.5) },
});

function Icon({ name, size = 9, color = "#ffffff" }) {
  return (
    <Svg viewBox="0 0 24 24" width={size} height={size} style={{ marginRight: mm(1.4) }}>
      {ICONS[name].map((d) => (
        <Path key={d} d={d} stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </Svg>
  );
}

const Sheet = ({ children, dark, assets }) => (
  <Page size="A4" orientation="landscape" style={s.page}>
    {dark && <Image src={assets.background} style={s.bg} fixed />}
    {children}
  </Page>
);

function Band({ children, align }) {
  const justifyContent = align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start";
  return <View style={[s.band, { justifyContent }]}>{children}</View>;
}

function ProductCard({ vehicle, large }) {
  const specs = specsOf(vehicle);
  const tableWidth = large ? mm(82) : "100%";
  return (
    <View style={[s.card, { width: large ? mm(110) : mm(80) }]} wrap={false}>
      <View style={s.photo}>
        {vehicle.thumbs?.[0] && <Image src={vehicle.thumbs[0]} style={s.photoImg} />}
      </View>
      <View style={{ width: tableWidth }}>
        <Link src={productUrl(vehicle)} style={s.name}>
          {vehicle.name}
        </Link>
        {specs.map(([k, val], i) => (
          <View key={k} style={[s.specRow, { backgroundColor: i % 2 ? C.rowB : C.rowA }]}>
            <Text style={s.specKey}>{k}</Text>
            <Text style={s.specVal} maxLines={2} textOverflow="ellipsis">
              {val}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function ProductPage({ page }) {
  const { category, items, first, number } = page;
  const right = number % 2 === 0;
  const rows = rowsFor(items);
  return (
    <Page size="A4" orientation="landscape" style={s.page}>
      <Text id={first ? `cat-${category.id}` : undefined} style={[s.pill, right ? s.pillRight : s.pillLeft]}>
        {category.name}
      </Text>
      <View style={[s.rows, rows.length === 1 && s.rowsSingle]}>
        {rows.map((row, i) => (
          <View key={i} style={s.row}>
            {row.map((v) => (
              <ProductCard key={v.id} vehicle={v} large={row.length <= 2} />
            ))}
          </View>
        ))}
      </View>
      <Band align={right ? "right" : "left"}>
        {right ? (
          <>
            <Text>{number}</Text>
            <Text style={s.bandSep}>|</Text>
            <Text style={[s.wordmark, s.bandWordmark]}>IMT</Text>
          </>
        ) : (
          <>
            <Text style={[s.wordmark, s.bandWordmark]}>IMT</Text>
            <Text style={s.bandSep}>|</Text>
            <Text>{number}</Text>
          </>
        )}
      </Band>
    </Page>
  );
}

/**
 * @param {{ pages, contents, company, lang, year, assets: { logo, background, qr } }} props
 *   assets are image sources: URLs in the browser, file paths in Node.
 */
export default function CatalogDocument({ pages, contents, company, lang, year, assets }) {
  const text = catalogText(lang);
  const about = aboutText(company, lang);
  const companyName = company.name || FALLBACK_COMPANY;
  return (
    <Document title={`${text.title} ${year}`} author={companyName} language={lang} creator="imtindonesia.com">
      <Sheet dark assets={assets}>
        <View style={s.cover}>
          <Image src={assets.logo} style={s.coverEmblem} />
          <Text style={s.coverWordmark}>IMT</Text>
          <Text style={s.coverSub}>Special Vehicle Manufacturer</Text>
        </View>
      </Sheet>

      {about && (
        <Sheet dark assets={assets}>
          <View style={s.about}>
            <Text style={s.aboutTitle}>{text.about}</Text>
            <Text style={s.aboutBody}>{about}</Text>
          </View>
        </Sheet>
      )}

      <Sheet assets={assets}>
        <View style={s.contents}>
          <Text style={s.contentsTitle}>{text.contents}</Text>
          {contents.map(({ category, page }) => (
            <Link key={category.id} src={`#cat-${category.id}`} style={s.contentsRow}>
              <Text>{category.name}</Text>
              <Text style={{ width: mm(9) }}>{page}</Text>
            </Link>
          ))}
          <Image src={assets.logo} style={s.contentsEmblem} />
        </View>
        <Band align="center">
          <Text style={[s.wordmark, s.bandWordmark]}>IMT</Text>
          <Text style={s.bandSep}>|</Text>
          <Text style={{ fontWeight: 700 }}>{companyName}</Text>
          <Text style={{ marginLeft: mm(1.5) }}>{`${text.catalogue} ${year}`}</Text>
        </Band>
      </Sheet>

      {pages.map((page) => (
        <ProductPage key={page.number} page={page} />
      ))}

      <Sheet dark assets={assets}>
        {assets.qr && (
          <View style={s.qr}>
            <Text>{text.qr}</Text>
            <View style={s.qrBox}>
              <Image src={assets.qr} />
            </View>
          </View>
        )}
        <View style={s.backContact}>
          <Text style={s.backName}>{companyName}</Text>
          {company.address && <Text>{company.address}</Text>}
          <View style={s.backLine}>
            {contactLines(company).map((c) => (
              <View key={c.icon} style={s.backItem}>
                <Icon name={c.icon} />
                <Text style={c.strong ? { fontWeight: 700 } : undefined}>{c.text}</Text>
              </View>
            ))}
          </View>
        </View>
      </Sheet>
    </Document>
  );
}
