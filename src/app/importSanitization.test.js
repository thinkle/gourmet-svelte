import { expect, it } from "vitest";
import { handleChunk } from "../importer/importer.js";

it("preserves recipe formatting while removing unsafe imported markup", () => {
  const recipe = { text: [] };
  handleChunk({
    tag: "text",
    detail: "Method",
    html: '<p onclick="bad()">Mix <em>well</em>.</p><script>bad()</script>' +
      '<a href="javascript:bad()">Notes</a>',
  }, {}, recipe);

  expect(recipe.text).toEqual([{
    header: "Method",
    body: "<p>Mix <em>well</em>.</p><a>Notes</a>",
  }]);
});
