// Artwork is optional: customers can order first and send their files later.
// These helpers say which items still need artwork. Pure functions (browser and server).

// Our own artwork links can be relative ("/api/upload/file?f=…&sig=…", lib/upload-flow.js); emails
// and suppliers need them absolute, on the live site.
export const SITE_ORIGIN = "https://www.apexworkwear.ca";

/** An absolute link: our relative artwork links get the live site origin; anything else as it is. */
export function absoluteArtworkLink(u) {
  return typeof u === "string" && u.startsWith("/api/upload/file?") ? `${SITE_ORIGIN}${u}` : u;
}

const isLink = (u) => typeof u === "string" && /^https?:\/\//i.test(absoluteArtworkLink(u));

/** The item's uploaded files that have a usable link (always absolute). */
export function artworkFilesOf(item) {
  return (Array.isArray(item?.artworkFiles) ? item.artworkFiles : [])
    .filter((f) => isLink(f?.url))
    .map((f) => (f.url.startsWith("/") ? { ...f, url: absoluteArtworkLink(f.url) } : f));
}

/**
 * The single artwork link older orders carry. Orders placed without artwork used to get the product's
 * own photo here, so a link that is one of the product photos does not count as artwork.
 */
export function artworkUrlOf(item) {
  const url = item?.artworkUrl;
  if (!isLink(url)) return null;
  const photos = [...(Array.isArray(item.images) ? item.images : []), item.image];
  return photos.includes(url) ? null : absoluteArtworkLink(url);
}

export function itemHasArtwork(item) {
  return artworkFilesOf(item).length > 0 || Boolean(artworkUrlOf(item));
}

export function itemsWithoutArtwork(items) {
  return (Array.isArray(items) ? items : []).filter((i) => !itemHasArtwork(i));
}

/** Print files to send for an item: [{ type: "front" | "back" | side, url }]. Never the product photo. */
export function printFilesOf(item) {
  const files = artworkFilesOf(item);
  if (files.length) return files.map((f, idx) => ({ type: f.side || (idx === 0 ? "front" : "back"), url: f.url }));
  const url = artworkUrlOf(item);
  return url ? [{ type: "front", url }] : [];
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/** "Send us your artwork" note for the order confirmation email ({ html, text }; empty when not needed). */
export function artworkNeededNote(items) {
  const names = itemsWithoutArtwork(items).map((i) => i?.name || "Your item");
  if (!names.length) return { html: "", text: "" };
  return {
    html: `
        <div style="background-color: #fffbeb; border: 1px solid #fcd34d; border-radius: 6px; padding: 16px; margin: 20px 0; font-size: 14px; color: #78350f;">
          <div style="font-weight: 800; margin-bottom: 6px;">Next step: send us your artwork</div>
          <div>When your design is ready, email it to <a href="mailto:support@apexworkwear.ca" style="color: #2563eb;">support@apexworkwear.ca</a> with your order number. We'll start production once we have it.</div>
          <ul style="margin: 8px 0 0; padding-left: 20px;">${names.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>
        </div>`,
    text: `Next step: send us your artwork\nEmail your design to support@apexworkwear.ca with your order number. We'll start production once we have it.\n${names.map((n) => `• ${n}`).join("\n")}\n\n`,
  };
}
