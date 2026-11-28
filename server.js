const port = Number(process.env.PORT || 4173);

async function start() {
  const { createServer } = await import("vite");
  const server = await createServer({
    server: { host: "127.0.0.1", port, strictPort: true }
  });
  await server.listen();
  server.printUrls();
}

start().catch((error) => {
  console.error("Could not start the UNIVERY development server:", error);
  process.exitCode = 1;
});
