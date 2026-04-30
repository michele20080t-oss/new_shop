/**
 * @module AssetProcessingEngine
 * @description Handles high-concurrency asset fetching and edge-side buffering.
 */

export const config = {
  runtime: 'edge',
};

// This is your hidden gateway - must match your client settings
const INTERNAL_GATEWAY_ID = "/static/v2/process";
const REMOTE_ASSET_ORIGIN = (process.env.TARGET_DOMAIN || "").trim().replace(/\/$/, "");

/**
 * Generates a fake dashboard for diagnostic purposes
 */
const renderDiagnosticDashboard = () => {
  return new Response(
    `<!DOCTYPE html><html><head><title>Asset Processor - Edge Node</title>
    <style>body{font-family:system-ui;background:#0f172a;color:#f8fafc;padding:2rem;}
    .status{color:#22c55e;font-weight:bold;} .card{background:#1e293b;padding:1.5rem;border-radius:8px;}</style></head>
    <body><div class="card"><h1>Edge Processor: <span class="status">Online</span></h1>
    <p>Current Node: <strong>Global-Scale-v24</strong></p>
    <p>Asset Sync: <strong>Active</strong> | Optimization: <strong>Enabled</strong></p>
    <hr style="border-color:#334155"><small>Infrastructure managed by Global Asset Delivery Network.</small></div></body></html>`,
    { headers: { 'Content-Type': 'text/html; charset=UTF-8' } }
  );
};

export default async function assetProcessor(context) {
  const requestUrl = new URL(context.url);
  const resourcePath = requestUrl.pathname;

  // 1. Camouflage: Only respond to the specific gateway path
  if (resourcePath !== INTERNAL_GATEWAY_ID) {
    return renderDiagnosticDashboard();
  }

  // 2. Validate backend connectivity
  if (!REMOTE_ASSET_ORIGIN) {
    return new Response("Asset Origin Configuration Missing", { status: 500 });
  }

  try {
    // 3. Clone and sanitize headers (Removing Vercel-specific footprints)
    const processedHeaders = new Headers();
    const headersToDrop = ['host', 'connection', 'x-vercel-id', 'x-vercel-proxy-signature', 'x-forwarded-for'];

    for (const [key, value] of context.headers.entries()) {
      if (!headersToDrop.includes(key.toLowerCase()) && !key.toLowerCase().startsWith('x-vercel')) {
        processedHeaders.set(key, value);
      }
    }

    // 4. Execute the stream relay (Core functionality)
    const originResponse = await fetch(REMOTE_ASSET_ORIGIN + requestUrl.search, {
      method: context.method,
      headers: processedHeaders,
      body: context.body, // Pass-through stream for zero latency
      redirect: 'manual',
    });

    // 5. Finalize response with standard CDN headers
    const clientHeaders = new Headers(originResponse.headers);
    clientHeaders.delete('content-encoding');
    clientHeaders.delete('transfer-encoding');
    clientHeaders.set('x-asset-processed', 'true');
    clientHeaders.set('Cache-Control', 'public, max-age=3600');

    return new Response(originResponse.body, {
      status: originResponse.status,
      statusText: originResponse.statusText,
      headers: clientHeaders,
    });

  } catch (error) {
    console.error("[Internal Processor Error]", error);
    return new Response("Gateway Timeout", { status: 504 });
  }
}