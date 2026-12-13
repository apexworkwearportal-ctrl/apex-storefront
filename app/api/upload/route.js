import cloudinary from "@/lib/cloudinary";

export async function POST(req) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!file) {
      return Response.json({ error: "No file uploaded" }, { status: 400 });
    }

    // Validate type (images or pdf)
    const allowedTypes = ["application/pdf", "image/png", "image/jpeg", "image/jpg", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      return Response.json({ error: "Invalid file type. Only PDFs and images are allowed." }, { status: 400 });
    }

    // Validate size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      return Response.json({ error: "File exceeds 10MB limit." }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // The declared type can be anything: look at the file's first bytes.
    const head = buffer.subarray(0, 12);
    const isPdf = buffer.subarray(0, 1024).includes("%PDF-");
    const isPng = head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    const isWebp = head.subarray(0, 4).toString("latin1") === "RIFF" && head.subarray(8, 12).toString("latin1") === "WEBP";
    if (!isPdf && !isPng && !isJpeg && !isWebp) {
      return Response.json({ error: "Invalid file type. Only PDFs and images are allowed." }, { status: 400 });
    }

    // Upload to Cloudinary using upload_stream
    const uploadResult = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: "apex-artwork",
          resource_type: "image", // images and PDFs; anything else is refused by Cloudinary too
          allowed_formats: ["pdf", "png", "jpg", "jpeg", "webp"],
        },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        }
      );
      stream.write(buffer);
      stream.end();
    });

    return Response.json({
      url: uploadResult.secure_url,
      name: file.name,
      size: file.size,
    });
  } catch (error) {
    console.error("Artwork upload failed:", error);
    return Response.json({ error: "The upload failed. Please try again." }, { status: 500 });
  }
}
