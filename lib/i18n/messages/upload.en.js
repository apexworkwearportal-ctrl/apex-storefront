// upload strings (en), owned by WP7 (artwork uploads). See lib/i18n/README.md.
// progress.*: components/UploadProgress.js. errors.*: every upload error, keyed by the camelCase
// form of its code (lib/upload-artwork.js uploadErrorText maps code → key). The English text must
// stay exactly the same as the constants in lib/upload-rules.js / lib/upload-flow.js.
// {email} is always support@apexworkwear.ca (SUPPORT_EMAIL), never translated.
const messages = {
  progress: {
    uploading: "Uploading… {percent}%",
    verifying: "Checking file…",
    done: "Uploaded ✓",
    dismiss: "Dismiss",
    label: "Upload progress",
  },
  errors: {
    tooBig: "This file is too big (over 500 MB). Please email it to {email} and mention your order.",
    svgTooBig: "This SVG is too big (over 20 MB). Please send it as a PDF, or email it to {email}.",
    unsafeSvg: "We can't accept this SVG: it contains scripts, links or other content we don't allow. Please export it again as a plain SVG (or a PDF), or email it to {email}.",
    unsafePdf: "We can't accept this PDF: it contains scripts, attachments or actions we don't allow. Please export it again as a plain print PDF, or email it to {email}.",
    encryptedPdf: "This PDF is password-protected or encrypted, so we can't check it. Please save it without security, or email it to {email}.",
    wrongType: "Please upload a PDF, PNG, JPG or SVG file.",
    empty: "This file is empty. Please choose the file again.",
    noFile: "Please choose a file to upload.",
    cancelled: "Upload cancelled.",
    expired: "This upload has expired. Please upload the file again.",
    incomplete: "The file did not arrive whole. Please try again, or email it to {email}.",
    rateLimited: "Too many uploads from this connection. Please wait a few minutes, or email the file to {email}.",
    tooManyRequests: "Too many requests. Please wait a few minutes.",
    notSetUp: "Uploads are not set up yet. Please email your file to {email}.",
    adminOnly: "Sign in as an admin to upload order files.",
    missingDetails: "Missing file details.",
    notFound: "File not found.",
    fileOpenFailed: "The file could not be opened. Please try again.",
    failed: "The upload failed. Please try again, or email the file to {email}.",
    // FILE_EXPIRED_MESSAGE (lib/upload-rules.js), used by the cart / checkout: {product} is the item name.
    fileExpired: "Your uploaded file for {product} has expired. Please upload it again.",
    fileExpiredGeneric: "Your uploaded file for an item in your cart has expired. Please upload it again.",
  },
};

export default messages;
