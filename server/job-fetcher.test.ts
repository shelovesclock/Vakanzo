import assert from "node:assert/strict";
import test from "node:test";
import { isPublicIpAddress, validateJobUrl } from "./job-fetcher";

test("private, loopback, link-local and unspecified addresses are blocked", () => {
  for (const address of [
    "127.0.0.1",
    "10.0.0.1",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "0.0.0.0",
    "::1",
    "fc00::1",
    "fe80::1",
  ]) {
    assert.equal(isPublicIpAddress(address), false, address);
  }
});

test("public addresses are allowed", () => {
  assert.equal(isPublicIpAddress("1.1.1.1"), true);
  assert.equal(isPublicIpAddress("2606:4700:4700::1111"), true);
});

test("unsafe URL forms are rejected before a request is made", async () => {
  await assert.rejects(validateJobUrl("file:///etc/passwd"));
  await assert.rejects(validateJobUrl("http://localhost/job"));
  await assert.rejects(validateJobUrl("http://127.0.0.1/job"));
  await assert.rejects(validateJobUrl("https://user:pass@example.com/job"));
  await assert.rejects(validateJobUrl("https://example.com:8443/job"));
});
