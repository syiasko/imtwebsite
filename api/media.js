// Media uploads to R2 with presigned URLs.
// Panel (Firebase ID token, staff only):
//   POST { action: "presign-photo", vehicleId }  -> { key, url, urlSm }
//   POST { action: "delete", keys: [...] }       -> { deleted }
// Upload link from the MCP tool create_photo_upload_link (no login; the
// signed ticket names one vehicle and the panel user who asked for it):
//   POST { action: "ticket-info", ticket }       -> { vehicle, photos, max }
//   POST { action: "ticket-presign", ticket }    -> { key, url, urlSm }
//   POST { action: "ticket-attach", ticket, keys } -> { added, photos }
import { HttpError, jsonHandler } from "../server/http.mjs";
import { must, supabaseAdmin, requireStaff } from "../server/supabase.mjs";
import { verify } from "../server/signed.mjs";
import {
  deleteMediaKeys,
  isManagedKey,
  newPhotoKey,
  photoFolder,
  presignPut,
  smallKey,
} from "../server/r2.mjs";
import { MAX_PHOTOS } from "../src/lib/media.js";

const presignPhoto = async (vehicleId) => {
  const key = newPhotoKey(vehicleId);
  const [url, urlSm] = await Promise.all([
    presignPut(key, "image/jpeg"),
    presignPut(smallKey(key), "image/jpeg"),
  ]);
  return { key, url, urlSm };
};

// The ticket only works while its creator still has panel access.
const ticketVehicle = async (ticket) => {
  const t = verify("upload", ticket);
  if (!t) throw new HttpError(401, "Link upload tidak valid atau sudah kedaluwarsa. Minta link baru ke AI.");
  const sb = supabaseAdmin();
  const profile = must(await sb.from("profiles").select("role").eq("id", t.u).maybeSingle());
  if (!profile || !["admin", "editor"].includes(profile.role)) {
    throw new HttpError(403, "Akun yang membuat link ini sudah tidak punya akses.");
  }
  const vehicle = must(await sb.from("vehicles").select("id, name, images").eq("id", t.v).maybeSingle());
  if (!vehicle) throw new HttpError(404, "Unit untuk link ini sudah dihapus.");
  return vehicle;
};

const ticketAction = async (body) => {
  const vehicle = await ticketVehicle(body.ticket);
  const photos = (vehicle.images || []).length;
  switch (body.action) {
    case "ticket-info":
      return { vehicle: vehicle.name, photos, max: MAX_PHOTOS };
    case "ticket-presign":
      if (photos >= MAX_PHOTOS) throw new HttpError(400, `Unit ini sudah punya ${MAX_PHOTOS} foto.`);
      return presignPhoto(vehicle.id);
    case "ticket-attach": {
      const folder = photoFolder(vehicle.id);
      const keys = Array.isArray(body.keys) ? body.keys : [];
      if (!keys.length || !keys.every((k) => isManagedKey(k) && k.startsWith(folder) && !k.endsWith("-sm.jpg"))) {
        throw new HttpError(400, "Daftar foto tidak valid.");
      }
      const images = [...(vehicle.images || []), ...keys.filter((k) => !vehicle.images?.includes(k))];
      if (images.length > MAX_PHOTOS) {
        throw new HttpError(400, `Maksimal ${MAX_PHOTOS} foto per unit; unit ini sudah punya ${photos}.`);
      }
      must(await supabaseAdmin().from("vehicles").update({ images }).eq("id", vehicle.id));
      return { added: images.length - photos, photos: images.length };
    }
    default:
      throw new HttpError(400, "action tidak dikenal.");
  }
};

export default jsonHandler(async (req, body) => {
  if (String(body.action || "").startsWith("ticket-")) return ticketAction(body);
  const user = await requireStaff(req);
  switch (body.action) {
    case "presign-photo":
      return presignPhoto(body.vehicleId);
    case "delete": {
      if (!Array.isArray(body.keys) || body.keys.length > 50) {
        throw new HttpError(400, "keys harus berupa daftar (maks 50).");
      }
      return { deleted: await deleteMediaKeys(body.keys), by: user.username };
    }
    default:
      throw new HttpError(400, "action tidak dikenal.");
  }
});
