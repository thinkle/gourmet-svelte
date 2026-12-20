import Times from "../utils/times.js";
import { getSurroundingSentence } from "../utils/textUtils.js";

const BLOCKS = "p, li, dd, dt, td, th, blockquote, h1, h2, h3, h4, h5, h6";

// Where a text node starts within the text of its block.
function offsetIn(block, node) {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let offset = 0;
  while (walker.nextNode() && walker.currentNode !== node) offset += walker.currentNode.data.length;
  return offset;
}

// Only walk text in the already-sanitized instruction HTML. Creating these
// controls with DOM methods preserves the prose and never interprets it as
// markup or puts it into a generated HTML attribute.
export function markRecipeTimes(html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);

  for (const node of nodes) {
    if (node.parentElement?.closest("a, button, ing, amount")) continue;

    const input = node.data;
    const block = node.parentElement?.closest(BLOCKS) ?? template.content;
    const blockText = block.textContent;
    const nodeOffset = offsetIn(block, node);
    const fragment = document.createDocumentFragment();
    let cursor = 0;
    for (const match of input.matchAll(Times.fancyTimeMatcher)) {
      let seconds = Times.getSecondsFromString(match[0]);
      if (!Number.isFinite(seconds) || seconds <= 0) continue;

      const leading = match[0].match(/^[\s,.–—:-]*/)[0];
      let start = match.index + leading.length;
      const end = match.index + match[0].trimEnd().length;
      // The matcher stops at the dash of a range ("10–12 minutes" matches
      // "12 minutes"). Keep the lower bound visible inside the same button,
      // and time the whole range, which counts as its shorter end: check
      // the cookies at 10.
      const range = input.slice(cursor, start).match(/\b\d+(?:\.\d+)?\s*[-–—]\s*$/);
      if (range) start -= range[0].length;
      const label = input.slice(start, end);
      if (!label) continue;
      if (range) {
        const shorter = Times.getSecondsFromString(label.replace(/[–—]/, "-"));
        if (Number.isFinite(shorter) && shorter > 0) seconds = Math.min(seconds, shorter);
      }

      const button = document.createElement("button");
      button.type = "button";
      button.className = "recipe-time";
      button.dataset.seconds = String(seconds);
      // The sentence it came from, so a timer can say what it is for.
      const context = getSurroundingSentence(blockText, nodeOffset + start);
      if (context) button.dataset.context = context.replace(/\s+/g, " ");
      button.setAttribute("aria-label", `Set a timer for ${label}`);
      button.textContent = label;
      fragment.append(input.slice(cursor, start), button);
      cursor = end;
    }
    if (cursor) {
      fragment.append(input.slice(cursor));
      node.replaceWith(fragment);
    }
  }
  return template.innerHTML;
}
