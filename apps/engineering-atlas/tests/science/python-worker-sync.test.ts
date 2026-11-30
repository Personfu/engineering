import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { THERMAL_PYTHON_SOURCE } from "@/science/python-program";

test("deployed Python worker executes the reviewed fixed program", () => {
  const worker = readFileSync(join(process.cwd(), "public/workers/thermal-python.mjs"), "utf8");
  const match = worker.match(/const program = `([\s\S]*?)`;/);
  expect(match?.[1]).toBe(THERMAL_PYTHON_SOURCE);
  expect(worker).not.toContain("data.code");
});
