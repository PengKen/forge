try {
  process.loadEnvFile(".env.local");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

process.env.PORT ||= "3080";

await import("../node_modules/next/dist/bin/next");
