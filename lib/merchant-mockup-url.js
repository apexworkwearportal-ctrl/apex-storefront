// Signed Cloudinary link for a "Your Design Here" image (server only: signing needs the API secret).
// Cloudinary fetches the garment photo, prints the artwork on it and caches the result on its CDN,
// so this server does no image work. The account restricts fetched images to signed links, which
// also means nobody else can make new variations on the account.
import cloudinary from "@/lib/cloudinary";
import { mockupBox, mockupTransformation } from "@/lib/merchant-mockup";

export function mockupConfigured() {
  return !!(process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_SECRET);
}

/** "" when it can't be built (no Cloudinary keys, no photo): the caller then sends the plain photo. */
export function mockupImageUrl({ image, calibration, kind, adjust, tone }) {
  if (!mockupConfigured() || !/^https:\/\/[^\s"'<>?#]+$/i.test(image || "") || !kind || kind === "off") return "";
  try {
    return cloudinary.url(image, {
      type: "fetch",
      sign_url: true,
      secure: true,
      urlAnalytics: false,
      raw_transformation: mockupTransformation(mockupBox(calibration, kind, adjust), tone),
    });
  } catch {
    return "";
  }
}
