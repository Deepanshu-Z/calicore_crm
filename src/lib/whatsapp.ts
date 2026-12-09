/**
 * Outbound WhatsApp messages to the gym owner/admin.
 *
 * Pick a provider with WHATSAPP_PROVIDER:
 *   - callmebot : free, sends only to your own number (simplest for owner alerts)
 *   - twilio    : Twilio WhatsApp API (sandbox or approved sender)
 *   - meta      : WhatsApp Cloud API (graph.facebook.com)
 *
 * WHATSAPP_ADMIN_NUMBER is the number that receives alerts, with country code (e.g. +919876543210).
 *
 * Note: Twilio and Meta only deliver free-form text inside a 24h customer-service window.
 * For reliable business-initiated alerts, set TWILIO_CONTENT_SID / META_WHATSAPP_TEMPLATE to an
 * approved template with 7 body variables (see README); the alert fields are passed as {{1}}..{{7}}.
 */

export type WhatsAppProvider = "callmebot" | "twilio" | "meta";

export interface WhatsAppMessage {
  /** Free-form text body (used when no template is configured). */
  text: string;
  /** Positional template variables {{1}}..{{n}} (used when a template is configured). */
  templateParams: string[];
}

export interface WhatsAppConfigStatus {
  provider: WhatsAppProvider | null;
  configured: boolean;
  recipientMasked: string | null;
  usesTemplate: boolean;
  missing: string[];
}

const REQUIRED_ENV: Record<WhatsAppProvider, string[]> = {
  callmebot: ["CALLMEBOT_API_KEY"],
  twilio: ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_WHATSAPP_FROM"],
  meta: ["META_WHATSAPP_TOKEN", "META_WHATSAPP_PHONE_NUMBER_ID"],
};

function env(name: string): string {
  return process.env[name]?.trim() ?? "";
}

function readProvider(): WhatsAppProvider | null {
  const value = env("WHATSAPP_PROVIDER").toLowerCase();
  return value === "callmebot" || value === "twilio" || value === "meta" ? value : null;
}

/** "+91 98765-43210" -> "+919876543210" */
export function toE164(raw: string): string {
  const digits = raw.replace(/[^\d]/g, "");
  return digits ? `+${digits}` : "";
}

export function maskNumber(raw: string): string {
  const e164 = toE164(raw);
  if (e164.length <= 6) return e164;
  return `${e164.slice(0, 3)}${"•".repeat(Math.max(0, e164.length - 7))}${e164.slice(-4)}`;
}

export function getWhatsAppConfig(): WhatsAppConfigStatus {
  const provider = readProvider();
  const recipient = env("WHATSAPP_ADMIN_NUMBER");
  const missing: string[] = [];
  if (!provider) missing.push("WHATSAPP_PROVIDER");
  if (!recipient) missing.push("WHATSAPP_ADMIN_NUMBER");
  if (provider) {
    for (const key of REQUIRED_ENV[provider]) {
      if (!env(key)) missing.push(key);
    }
  }
  const usesTemplate =
    (provider === "twilio" && Boolean(env("TWILIO_CONTENT_SID"))) ||
    (provider === "meta" && Boolean(env("META_WHATSAPP_TEMPLATE")));

  return {
    provider,
    configured: missing.length === 0,
    recipientMasked: recipient ? maskNumber(recipient) : null,
    usesTemplate,
    missing,
  };
}

export function getAdminRecipient(): string {
  return toE164(env("WHATSAPP_ADMIN_NUMBER"));
}

async function readErrorBody(res: Response): Promise<string> {
  const body = await res.text().catch(() => "");
  return body.slice(0, 300) || res.statusText;
}

async function sendViaCallMeBot(to: string, message: WhatsAppMessage) {
  const url = new URL("https://api.callmebot.com/whatsapp.php");
  url.searchParams.set("phone", to);
  url.searchParams.set("text", message.text);
  url.searchParams.set("apikey", env("CALLMEBOT_API_KEY"));
  const res = await fetch(url, { method: "GET", signal: AbortSignal.timeout(20000) });
  const body = await res.text().catch(() => "");
  // CallMeBot can answer 200 with an error page, so inspect the body as well.
  if (!res.ok || /error|invalid|not\s+allowed/i.test(body)) {
    throw new Error(`CallMeBot: ${body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 200) || res.status}`);
  }
}

async function sendViaTwilio(to: string, message: WhatsAppMessage) {
  const sid = env("TWILIO_ACCOUNT_SID");
  const form = new URLSearchParams();
  form.set("From", `whatsapp:${toE164(env("TWILIO_WHATSAPP_FROM"))}`);
  form.set("To", `whatsapp:${to}`);
  const contentSid = env("TWILIO_CONTENT_SID");
  if (contentSid) {
    form.set("ContentSid", contentSid);
    form.set(
      "ContentVariables",
      JSON.stringify(
        Object.fromEntries(message.templateParams.map((value, i) => [String(i + 1), value]))
      )
    );
  } else {
    form.set("Body", message.text);
  }
  const auth = Buffer.from(`${sid}:${env("TWILIO_AUTH_TOKEN")}`).toString("base64");
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form.toString(),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Twilio ${res.status}: ${await readErrorBody(res)}`);
}

async function sendViaMeta(to: string, message: WhatsAppMessage) {
  const version = env("META_WHATSAPP_API_VERSION") || "v21.0";
  const template = env("META_WHATSAPP_TEMPLATE");
  const payload = template
    ? {
        messaging_product: "whatsapp",
        to: to.replace("+", ""),
        type: "template",
        template: {
          name: template,
          language: { code: env("META_WHATSAPP_TEMPLATE_LANG") || "en" },
          components: [
            {
              type: "body",
              parameters: message.templateParams.map((text) => ({ type: "text", text })),
            },
          ],
        },
      }
    : {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: to.replace("+", ""),
        type: "text",
        text: { preview_url: false, body: message.text },
      };

  const res = await fetch(
    `https://graph.facebook.com/${version}/${env("META_WHATSAPP_PHONE_NUMBER_ID")}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env("META_WHATSAPP_TOKEN")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
    }
  );
  if (!res.ok) throw new Error(`Meta ${res.status}: ${await readErrorBody(res)}`);
}

/** Sends one message. Throws with a readable error if the provider rejects it. */
export async function sendWhatsApp(to: string, message: WhatsAppMessage): Promise<void> {
  const config = getWhatsAppConfig();
  if (!config.configured || !config.provider) {
    throw new Error(`WhatsApp is not configured (missing: ${config.missing.join(", ")})`);
  }
  if (!to) throw new Error("Recipient number is empty");

  switch (config.provider) {
    case "callmebot":
      return sendViaCallMeBot(to, message);
    case "twilio":
      return sendViaTwilio(to, message);
    case "meta":
      return sendViaMeta(to, message);
  }
}
