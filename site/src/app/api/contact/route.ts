import { NextResponse } from "next/server";

type ContactBody = {
  mode?: "demo" | "contact";
  name?: string;
  company?: string;
  email?: string;
  phone?: string;
  message?: string;
};

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as ContactBody | null;
  if (!body) {
    return NextResponse.json({ ok: false, error: "Invalid request" }, { status: 400 });
  }

  const mode = body.mode === "contact" ? "contact" : "demo";
  const name = (body.name ?? "").trim().slice(0, 120);
  const company = (body.company ?? "").trim().slice(0, 160);
  const email = (body.email ?? "").trim().slice(0, 200);
  const phone = (body.phone ?? "").trim().slice(0, 60);
  const message = (body.message ?? "").trim().slice(0, 2000);

  if (!name || !company || (!email && !phone)) {
    return NextResponse.json({ ok: false, error: "Missing required fields" }, { status: 400 });
  }

  const resendKey = process.env.RESEND_API_KEY;
  const to = process.env.CONTACT_TO_EMAIL || "hello@fairshift.io";
  const from = process.env.CONTACT_FROM_EMAIL || "FairShift <onboarding@resend.dev>";

  if (!resendKey) {
    return NextResponse.json({ ok: true, delivered: false });
  }

  const subject = mode === "demo" ? `FairShift demo request — ${company}` : `FairShift inquiry — ${company}`;
  const text = [
    `Type: ${mode === "demo" ? "Book a demo" : "Email us"}`,
    `Name: ${name}`,
    `Company: ${company}`,
    email ? `Email: ${email}` : null,
    phone ? `Phone: ${phone}` : null,
    message ? `\nMessage:\n${message}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      ...(email ? { reply_to: email } : {}),
      subject,
      text,
    }),
  });

  if (!res.ok) {
    return NextResponse.json({ ok: true, delivered: false });
  }

  return NextResponse.json({ ok: true, delivered: true });
}
