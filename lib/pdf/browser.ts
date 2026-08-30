import { existsSync } from "node:fs";
import chromium from "@sparticuz/chromium";
import puppeteer, { type Browser } from "puppeteer-core";

/**
 * Vercel sets VERCEL=1 in every deployed environment (production and
 * preview), but not in local `next dev`. @sparticuz/chromium ships a
 * Linux-only "headless shell" binary built specifically for that serverless
 * environment — it cannot run on a local Windows/macOS/Linux-desktop dev
 * machine. Local development instead launches whatever Chrome/Edge is
 * already installed on the machine.
 */
const IS_VERCEL = process.env.VERCEL === "1";

const LOCAL_CHROME_CANDIDATES: Partial<Record<NodeJS.Platform, string[]>> = {
  win32: [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  ],
  darwin: [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ],
  linux: [
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium-browser",
    "/usr/bin/chromium",
  ],
};

function findLocalChromeExecutable(): string | null {
  const candidates = LOCAL_CHROME_CANDIDATES[process.platform] ?? [];
  return candidates.find((candidatePath) => existsSync(candidatePath)) ?? null;
}

export class PdfBrowserLaunchError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "PdfBrowserLaunchError";
  }
}

/**
 * Launches a Chromium instance suitable for rendering a PDF, branching on
 * environment:
 *
 * - On Vercel: @sparticuz/chromium's bundled serverless binary, with its
 *   recommended flags (`chromium.args`) and the "shell" headless mode it
 *   requires.
 * - Locally: a Chrome/Edge installation already present on the developer's
 *   machine, located via PUPPETEER_EXECUTABLE_PATH or common install paths.
 */
export async function launchPdfBrowser(): Promise<Browser> {
  if (IS_VERCEL) {
    try {
      const executablePath = await chromium.executablePath();
      return await puppeteer.launch({
        args: puppeteer.defaultArgs({ args: chromium.args, headless: "shell" }),
        executablePath,
        headless: "shell",
      });
    } catch (error) {
      throw new PdfBrowserLaunchError(
        "Failed to launch the serverless Chromium binary (@sparticuz/chromium). " +
          "This usually means the Vercel function ran out of memory or disk space " +
          "while extracting Chromium.",
        { cause: error },
      );
    }
  }

  const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH ?? findLocalChromeExecutable();

  if (!executablePath) {
    throw new PdfBrowserLaunchError(
      "No local Chrome or Edge installation found for PDF generation. Install Google Chrome " +
        "or Microsoft Edge, or set the PUPPETEER_EXECUTABLE_PATH environment variable to your " +
        "browser's executable path.",
    );
  }

  try {
    return await puppeteer.launch({
      executablePath,
      headless: true,
    });
  } catch (error) {
    throw new PdfBrowserLaunchError(
      `Failed to launch the local browser at "${executablePath}" for PDF generation.`,
      { cause: error },
    );
  }
}
