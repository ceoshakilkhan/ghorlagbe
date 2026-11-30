import "dotenv/config";

const requiredEnv = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required in server/.env`);
  return value;
};



export const config = {
  clientUrls: (process.env.CLIENT_URL ?? "http://localhost:5173")
    .split(",")
    .map((url) => url.trim())
    .filter(Boolean),
  databaseUrl: requiredEnv("DATABASE_URL"),
  port: Number(process.env.PORT) || 4000,
  jwtSecret: requiredEnv("JWT_SECRET"),
};
