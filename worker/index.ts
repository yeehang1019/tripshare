import {withAccessIdentity,type AccessEnv} from '../lib/access-identity';
import {compressJSON} from '../lib/response-compression';
import {measuredResponse} from '../lib/response-metrics';
import {backupDatabase} from '../lib/backup';
/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";

interface Env extends AccessEnv {
  ASSETS: Fetcher;
  DB: D1Database;
  /** Optional KV namespace for the daily snapshot; absent means no backup. */
  BACKUPS?: unknown;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const worker = {
  async fetch(incoming: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    // With Cloudflare Access configured, identity comes only from the verified token.
    const request = await withAccessIdentity(incoming, env);
    const url = new URL(request.url);

    if (url.pathname === "/_vinext/image") {
      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      return handleImageOptimization(request, {
        fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
        transformImage: async (body, { width, format, quality }) => {
          const result = await env.IMAGES.input(body).transform(width > 0 ? { width } : {}).output({ format, quality });
          return result.response();
        },
      }, allowedWidths);
    }

    const response=await compressJSON(request,await measuredResponse(request,()=>handler.fetch(request, env, ctx),ctx));
    return response;
  },

  async scheduled(_event: unknown, env: Env, ctx: ExecutionContext): Promise<void> {
    if (!env.BACKUPS) return;
    ctx.waitUntil(backupDatabase(env.DB, env.BACKUPS).then(result => console.log('backup', JSON.stringify(result))));
  },
};

export default worker;
