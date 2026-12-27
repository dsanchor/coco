import { unlink } from "node:fs/promises";

export default async function teardown() {
  const file = process.env.COCO_E2E_DATA_FILE;
  if (file) await unlink(file).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
  });
}
