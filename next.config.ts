import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @sparticuz/chromium loads its Chromium binary via dynamic `fs` calls at
  // runtime rather than static `require`/`import`, so Next's output file
  // tracer never detects the `.br` binary assets under its `bin/` folder as
  // a dependency of this route and excludes them from the deployed
  // serverless function. Without them, chromium.executablePath() has
  // nothing to decompress in production. Force-include them explicitly.
  outputFileTracingIncludes: {
    "/api/generate-pdf": ["./node_modules/@sparticuz/chromium/bin/**/*"],
  },
};

export default nextConfig;
