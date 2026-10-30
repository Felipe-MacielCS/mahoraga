// Reads emails caught by the local stack's Mailpit inbox (never really sent).
const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

type Summary = { ID: string; Created: string };

async function search(address: string): Promise<Summary[]> {
  const query = encodeURIComponent(`to:"${address}"`);
  const res = await fetch(`${MAILPIT}/api/v1/search?query=${query}`);
  if (!res.ok) throw new Error(`Mailpit search failed: ${res.status}`);
  const body = (await res.json()) as { messages: Summary[] };
  return body.messages;
}

export async function countEmailsTo(address: string): Promise<number> {
  return (await search(address)).length;
}

/** Waits for the newest email to `address` and returns its HTML and reset link. */
export async function latestEmailTo(address: string, { timeoutMs = 10_000, after = 0 } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const messages = (await search(address)).filter((m) => Date.parse(m.Created) >= after);
    if (messages.length > 0) {
      const res = await fetch(`${MAILPIT}/api/v1/message/${messages[0].ID}`);
      const message = (await res.json()) as { HTML: string; Subject: string };
      const href = message.HTML.match(/href="([^"]*\/auth\/confirm[^"]*)"/)?.[1];
      return { subject: message.Subject, html: message.HTML, confirmLink: href?.replaceAll("&amp;", "&") };
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No email to ${address} within ${timeoutMs}ms`);
}
