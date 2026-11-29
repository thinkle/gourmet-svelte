import Times from "../utils/times.js";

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
    const fragment = document.createDocumentFragment();
    let cursor = 0;
    for (const match of input.matchAll(Times.fancyTimeMatcher)) {
      const seconds = Times.getSecondsFromString(match[0]);
      if (!Number.isFinite(seconds) || seconds <= 0) continue;

      const leading = match[0].match(/^[\s,.–—:-]*/)[0];
      let start = match.index + leading.length;
      const end = match.index + match[0].trimEnd().length;
      // The kept matcher reads a hyphenated range as its upper bound. Keep
      // the lower bound visible inside the same button and use that duration.
      const range = input.slice(cursor, start).match(/\b\d+(?:\.\d+)?\s*[-–—]\s*$/);
      if (range) start -= range[0].length;
      const label = input.slice(start, end);
      if (!label) continue;

      const button = document.createElement("button");
      button.type = "button";
      button.className = "recipe-time";
      button.dataset.seconds = String(seconds);
      button.setAttribute("aria-label", `Start a timer for ${label}`);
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
