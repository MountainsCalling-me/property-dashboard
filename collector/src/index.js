import { runCollection } from "./collector.js";
import { handleRequest } from "./routes.js";

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runCollection(env.DB, env.REALTY_API_KEY));
  },

  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/test-run") {
      const result = await runCollection(env.DB, env.REALTY_API_KEY, { force: true });
      return Response.json(result);
    }

    if (url.pathname === "/debug-fetch") {
      const zip = url.searchParams.get("zip") || "93644";
      const page = parseInt(url.searchParams.get("page") || "1");
      const priceFilter = "0-1100000_price/";
      const zillowUrl = page <= 1
        ? `https://www.zillow.com/homes/${zip}_rb/${priceFilter}`
        : `https://www.zillow.com/homes/${zip}_rb/${priceFilter}${page}_p/`;
      const apiUrl = `https://zillow.realtyapi.io/search/byurl?url=${encodeURIComponent(zillowUrl)}`;

      const resp = await fetch(apiUrl, {
        headers: { "x-realtyapi-key": env.REALTY_API_KEY },
      });

      const body = await resp.text();
      const respHeaders = Object.fromEntries(resp.headers.entries());

      return Response.json({
        requestUrl: apiUrl,
        zillowUrl,
        page,
        responseStatus: resp.status,
        responseHeaders: respHeaders,
        bodyLength: body.length,
        bodyPreview: body.slice(0, 500),
      });
    }

    return handleRequest(request, env);
  },
};
