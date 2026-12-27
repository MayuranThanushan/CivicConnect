import { expect, test } from "vitest";
import { readFileSync } from "node:fs";

test("the security headers survive Windows line endings", () => {
  expect(readFileSync(".gitattributes", "utf8")).toContain("eol=lf");
  expect(readFileSync("public/_headers", "utf8")).not.toContain("\r");
});
