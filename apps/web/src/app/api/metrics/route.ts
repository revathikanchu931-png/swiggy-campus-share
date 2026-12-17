export function GET(): Response {
  const memory = process.memoryUsage();
  return Response.json(
    {
      status: "ok",
      uptimeSeconds: Math.floor(process.uptime()),
      memoryBytes: {
        residentSet: memory.rss,
        heapUsed: memory.heapUsed,
        heapTotal: memory.heapTotal,
        external: memory.external,
      },
    },
    { headers: { "cache-control": "no-store" } },
  );
}

