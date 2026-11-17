export function onRequest() {
  return new Response("404 Not Found", {
    status: 404,
    headers: {
      "Content-Type": "text/plain; charset=UTF-8"
    }
  });
}
