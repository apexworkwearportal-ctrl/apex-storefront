"use client";

// Email customer: subject + message, then "Preview email…" opens the preview (NotifyCustomerDialog)
// before anything is sent (POST /api/admin/orders/send-email {type:"custom"}, the page's handler).
import { Mail } from "lucide-react";
import { Button, Input, Label, Note, Sheet, Textarea } from "@/components/admin/ui";
import { useStableHandler } from "@/components/admin/EmailFlow";

export default function CustomEmailSheet({ open, onClose, order, subject, onSubject, message, onMessage, onPreview, sending, status }) {
  const close = useStableHandler(onClose);
  if (!order) return null;
  const to = order.shippingAddress?.ShipEmail || order.shippingAddress?.email || order.userEmail || "Customer";
  return (
    <Sheet
      open={open}
      onClose={close}
      icon={Mail}
      title="Email customer"
      subtitle={<>Goes to <b>{to}</b> with the official Apex Workwear &amp; Print branded header and footer.</>}
      busy={sending}
      footer={<>
        <Button variant="ghost" onClick={onClose} disabled={sending}>Cancel</Button>
        <Button variant="primary" icon={Mail} loading={sending} disabled={sending} onClick={onPreview}>{sending ? "Sending..." : "Preview email…"}</Button>
      </>}
    >
      <Label label="Subject">
        <Input type="text" value={subject} onChange={(e) => onSubject(e.target.value)} placeholder="Subject" />
      </Label>
      <Label label="Message" help="New lines become paragraphs. You see the email before it is sent.">
        <Textarea rows={6} value={message} onChange={(e) => onMessage(e.target.value)} placeholder="Write your email body here... Newlines are formatted into paragraphs." />
      </Label>
      {status ? <Note tone={status.includes("success") ? "ok" : "bad"}>{status}</Note> : null}
    </Sheet>
  );
}
