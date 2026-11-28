import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { AlertLog } from "./ports";

export function createMemoryAlertLog(): AlertLog {
  const enviadas = new Set<string>();
  return {
    yaEnviada: async (clave) => enviadas.has(clave),
    registrar: async (clave) => void enviadas.add(clave),
  };
}

/**
 * JSON-file log. Railway cron runs are fresh processes, so point `path` at a
 * mounted volume to keep reminders from being sent twice.
 */
export function createFileAlertLog(path: string): AlertLog {
  const leer = async (): Promise<string[]> => {
    try {
      return JSON.parse(await readFile(path, "utf8")) as string[];
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
  };
  return {
    yaEnviada: async (clave) => (await leer()).includes(clave),
    registrar: async (clave) => {
      const claves = await leer();
      if (claves.includes(clave)) return;
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, JSON.stringify([...claves, clave], null, 2));
    },
  };
}
