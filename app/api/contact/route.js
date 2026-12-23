import resend from "@/lib/resend";
import { getAllAdminEmails } from "@/lib/emails";

export async function POST(req) {
  try {
    const { name, email, subject, message } = await req.json();

    if (!name || !email || !subject || !message) {
      return Response.json({ error: "Missing required fields" }, { status: 400 });
    }

    console.log(`Received contact form inquiry from: ${name} <${email}>`);
    console.log(`Subject: ${subject}`);
    console.log(`Message: ${message}`);

    const apiKey = process.env.RESEND_API_KEY;

    if (!apiKey || apiKey === "mock_resend_key" || apiKey === "") {
      console.warn("Resend API key is not configured. Email logged to console.");
      return Response.json({
        success: true,
        message: "Your message has been sent successfully.",
      });
    }

    const fromEmail = process.env.RESEND_FROM_EMAIL || "info@notification.apexworkwear.ca";
    const adminRecipients = await getAllAdminEmails();

    // Send email using Resend to all admins
    const emailRes = await resend.emails.send({
      from: `Apex Workwear <${fromEmail}>`,
      to: adminRecipients,
      reply_to: email,
      subject: `[Contact Form] ${subject} - from ${name}`,
      text: `You have received a new contact inquiry from the Apex Storefront.

Name: ${name}
Email: ${email}
Subject: ${subject}

Message:
${message}
`,
    });

    if (emailRes.error) {
      throw new Error(emailRes.error.message || "Failed to send email");
    }

    return Response.json({
      success: true,
      message: "Your message has been sent successfully.",
    });
  } catch (error) {
    // The email provider's own error text stays in the server log, never in the customer's answer.
    console.error("Error processing contact form:", error);
    return Response.json({ error: "Could not send your message. Please try again.", code: "contact_send_failed" }, { status: 500 });
  }
}
