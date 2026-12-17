// Company defaults, used until settings/company in Supabase says otherwise.

// Signage greeting shown while settings/greeting is empty. The signage app
// (syiasko/imt-signage, src/firebase/data.js) keeps the same text.
export const DEFAULT_GREETING_TEXT =
  "Selamat Datang di IMT Karoseri, Mitra Terpercaya Kendaraan Khusus Indonesia";

// Default address used in the public site copy.
const defaultAddress =
  "Kp. Babakan Rawahaur No. 100, Babakan Madang, Sentul, Jawa Barat 16810";

// Google Maps recognises this as a registered Place: searching for it
// drops the pin on the workshop with the correct label, which is what we
// want on the footer map. Fall back to the raw address only if a future
// admin clears this field.
export const DEFAULT_MAPS_PLACE_QUERY =
  "PT. Indraprasta Mulia Teknik Karoseri 100";

export const buildMapsEmbedUrl = (query) =>
  `https://maps.google.com/maps?q=${encodeURIComponent(query)}&output=embed`;

export const initialCompanySettings = {
  name: "PT. INDRAPRASTA MULIA TEKNIK",
  shortName: "IMT Karoseri",
  tagline: "Spesialis Karoseri Kendaraan Khusus & Custom Built Indonesia",
  phone: "+6281322315332",
  whatsapp: "+6281322315332",
  email: "rtnayulstr@gmail.com",
  address: defaultAddress,
  hours: "Senin - Sabtu, 08.00 - 17.00 WIB",
  // YouTube: paste a video URL, playlist URL, or channel URL.
  youtubeUrl: "https://www.youtube.com/@Karoseri100",
  youtubeSectionTitle: "Lihat Karya Kami di YouTube",
  youtubeSectionSubtitle:
    "Saksikan langsung proses produksi & hasil unit kendaraan khusus kami.",
  // Maps
  mapsShareUrl: "https://maps.app.goo.gl/ten5WKJodV3D2RHk6",
  mapsPlaceQuery: DEFAULT_MAPS_PLACE_QUERY,
  mapsEmbedUrl: buildMapsEmbedUrl(DEFAULT_MAPS_PLACE_QUERY),
  // "Tentang Kami / About Us" page of the generated PDF catalog (/katalog).
  aboutId:
    "PT. Indraprasta Mulia Teknik (IMT) adalah perusahaan industri karoseri kendaraan khusus yang memproduksi kendaraan berskala domestik hingga internasional dengan kebutuhan dan tujuan yang beraneka ragam. Kami mengutamakan dampak yang bermanfaat dalam setiap inovasi.",
  aboutEn:
    "PT. Indraprasta Mulia Teknik (IMT) is a special vehicle manufacturer that produces both domestic and international scale vehicles for various needs and purposes. We always aim for purposeful impact in every innovation.",
};
