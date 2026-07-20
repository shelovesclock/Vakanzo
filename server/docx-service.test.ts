import assert from "node:assert/strict";
import test from "node:test";
import { generateDocx, validateDocxArchive } from "./docx-service";

test("generated DOCX files pass archive validation", async () => {
  const document = await generateDocx("EXPERIENCE\n- Built secure web applications");
  assert.doesNotThrow(() => validateDocxArchive(document));
});

test("a generic ZIP signature is not accepted as DOCX", () => {
  assert.throws(() => validateDocxArchive(Buffer.from("PK\u0003\u0004not-a-docx")));
});
