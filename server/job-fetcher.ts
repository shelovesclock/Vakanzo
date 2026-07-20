import { lookup } from "node:dns/promises";
import { Buffer } from "node:buffer";
import ipaddr from "ipaddr.js";
import { JSDOM } from "jsdom";
import { Readability } from "@mozilla/readability";
import { convert } from "html-to-text";

const MAX_URL_LENGTH = 2_048;
const MAX_REDIRECTS = 3;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 15_000;
const ALLOWED_CONTENT_TYPES = ["text/html", "application/xhtml+xml", "text/plain"];

export class UnsafeJobUrlError extends Error {
  constructor(message = "The job URL is not allowed") {
    super(message);
    this.name = "UnsafeJobUrlError";
  }
}

export function isPublicIpAddress(address: string): boolean {
  if (!ipaddr.isValid(address)) return false;
  return ipaddr.process(address).range() === "unicast";
}

function isAllowedHost(hostname: string, allowedHosts: readonly string[]): boolean {
  if (allowedHosts.length === 0) return true;
  return allowedHosts.some(
    (allowedHost) =>
      hostname === allowedHost || hostname.endsWith(`.${allowedHost}`),
  );
}

export async function validateJobUrl(
  input: string,
  allowedHosts: readonly string[] = [],
): Promise<URL> {
  if (!input || input.length > MAX_URL_LENGTH) {
    throw new UnsafeJobUrlError("The job URL is missing or too long");
  }

  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new UnsafeJobUrlError("The job URL is invalid");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new UnsafeJobUrlError("Only HTTP and HTTPS URLs are supported");
  }
  if (url.username || url.password) {
    throw new UnsafeJobUrlError("URLs containing credentials are not allowed");
  }
  if (
    url.port &&
    !((url.protocol === "http:" && url.port === "80") ||
      (url.protocol === "https:" && url.port === "443"))
  ) {
    throw new UnsafeJobUrlError("Non-standard URL ports are not allowed");
  }

  const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    !isAllowedHost(hostname, allowedHosts)
  ) {
    throw new UnsafeJobUrlError();
  }

  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new UnsafeJobUrlError("The job URL host could not be resolved");
  }

  if (addresses.length === 0 || addresses.some(({ address }) => !isPublicIpAddress(address))) {
    throw new UnsafeJobUrlError();
  }

  return url;
}

async function readLimitedBody(response: Response): Promise<string> {
  const contentLength = Number(response.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_RESPONSE_BYTES) {
    throw new Error("The job page is too large");
  }
  if (!response.body) throw new Error("The job page returned an empty response");

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_RESPONSE_BYTES) {
      await reader.cancel();
      throw new Error("The job page is too large");
    }
    chunks.push(value);
  }

  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))).toString("utf8");
}

export async function fetchJobDescription(
  input: string,
  allowedHosts: readonly string[] = [],
): Promise<{ text: string; title?: string; company?: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    let url = await validateJobUrl(input, allowedHosts);

    for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount++) {
      const response = await fetch(url, {
        signal: controller.signal,
        redirect: "manual",
        headers: {
          "User-Agent": "Vakanzo/1.0 (self-hosted job description fetcher)",
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
          "Accept-Language": "en-US,en;q=0.5",
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location || redirectCount === MAX_REDIRECTS) {
          throw new Error("The job page redirected too many times");
        }
        url = await validateJobUrl(new URL(location, url).toString(), allowedHosts);
        continue;
      }

      if (!response.ok) throw new Error(`The job page returned HTTP ${response.status}`);

      const contentType = (response.headers.get("content-type") || "")
        .split(";", 1)[0]
        .trim()
        .toLowerCase();
      if (contentType && !ALLOWED_CONTENT_TYPES.includes(contentType)) {
        throw new Error("The job URL did not return an HTML or text page");
      }

      const html = await readLimitedBody(response);
      const dom = new JSDOM(html, { url: url.toString() });
      const reader = new Readability(dom.window.document);
      const article = reader.parse();

      if (article?.textContent && article.textContent.trim().length >= 50) {
        return {
          text: article.textContent.trim().substring(0, 100_000),
          title: article.title || undefined,
        };
      }

      const plainText = convert(html, {
        wordwrap: false,
        selectors: [
          { selector: "img", format: "skip" },
          { selector: "script", format: "skip" },
          { selector: "style", format: "skip" },
        ],
      }).trim();

      if (plainText.length < 50) throw new Error("Could not extract meaningful content");

      return {
        text: plainText.substring(0, 100_000),
        title: dom.window.document.title || undefined,
      };
    }

    throw new Error("The job page redirected too many times");
  } finally {
    clearTimeout(timeout);
  }
}
