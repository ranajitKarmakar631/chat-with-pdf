import "dotenv/config";
import { runner } from "node-pg-migrate";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const allowedDirections = ["up", "down", "redo"] as const;
type MigrationDirection = (typeof allowedDirections)[number];

const directionArg = process.argv[2] ?? "up";

if (!allowedDirections.includes(directionArg as MigrationDirection)) {
  throw new Error(
    `Invalid migration direction: ${directionArg}. Use: ${allowedDirections.join(", ")}`
  );
}

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is missing. Add it to your .env file.");
}

const currentDirectory = dirname(fileURLToPath(import.meta.url));
const migrationsDirectory = resolve(currentDirectory, "migrations");

if (directionArg === "redo") {
  await runner({
    databaseUrl,
    dir: migrationsDirectory,
    direction: "down",
    count: 1,
    migrationsTable: "pgmigrations",
    checkOrder: true,
    verbose: true,
  });
  await runner({
    databaseUrl,
    dir: migrationsDirectory,
    direction: "up",
    count: 1,
    migrationsTable: "pgmigrations",
    checkOrder: true,
    verbose: true,
  });
} else {
  await runner({
    databaseUrl,
    dir: migrationsDirectory,
    direction: directionArg as "up" | "down",
    migrationsTable: "pgmigrations",
    checkOrder: true,
    verbose: true,
  });
}
