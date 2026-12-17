export function GET(): Response { return Response.json({ status: "ok", service: "campus-share", at: new Date().toISOString() }); }

