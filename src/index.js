export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/") {
      return Response.json({
        name: "DRUKMA AI",
        status: "initializing",
        message: "DRUKMA backend is online."
      });
    }

    if (request.method === "GET" && url.pathname === "/health") {
      return Response.json({
        status: "ok",
        service: "drukma-ai-api",
        timestamp: new Date().toISOString()
      });
    }

    return Response.json(
      {
        error: "Not Found",
        message: "The requested endpoint does not exist."
      },
      { status: 404 }
    );
  }
};
