import { Check } from "lucide-react";

// Bullet markers sellers type at the start of a line; replaced by a tick icon.
const MARKER_RE = /^(?:✅|✔️?|✓|☑️?|•|·|▪️?|►|➤|➜|→|-|\*|\d+[.)])\s*/u;
// One or more emoji at the start of a line, e.g. "💥 Why buy this?".
const LEADING_EMOJI_RE = /^(?:[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}]️?‍?\s*)+/u;

function cleanLine(raw) {
  return raw
    .replace(/<[^>]*>/g, "") // stray HTML such as </strong>
    .replace(/\s*\(\s*\)/g, "") // empty "()" left by copy-paste
    .trim();
}

const endsLikeHeading = (text) => text.length <= 60 && /[:?]$/.test(text);

/**
 * Turns a seller-written description into blocks: { type: "text" | "heading", text } and
 * { type: "list", items }. Handles ✅/✔ bullets, emoji-led feature lines, headings with or
 * without a colon, and descriptions saved without line breaks.
 */
export function parseDescription(input) {
  let source = String(input || "").replace(/\r\n?/g, "\n").trim();
  if (!source) return [];
  if (!source.includes("\n")) source = source.replace(/\s+(?=(?:✅|✔️?|✓|☑️?)\s)/gu, "\n");

  const lines = source.split("\n").map(cleanLine);
  const blocks = [];
  const pushItem = (text) => {
    const last = blocks[blocks.length - 1];
    if (last?.type === "list") last.items.push(text);
    else blocks.push({ type: "list", items: [text] });
  };

  let underHeading = false; // plain lines directly below a heading are points of that heading
  lines.forEach((line, i) => {
    if (!line) {
      underHeading = false;
      return;
    }
    const next = lines[i + 1] || "";
    const withoutEmoji = line.replace(LEADING_EMOJI_RE, "").trim();
    const emojiLed = withoutEmoji !== line && withoutEmoji.length > 0;

    if (MARKER_RE.test(line) && line.replace(MARKER_RE, "")) {
      pushItem(line.replace(MARKER_RE, ""));
      return;
    }
    // "💥 Why buy this?", "Condition:", or a short emoji label followed by its lines ("🚀 Key Features").
    const isHeading =
      endsLikeHeading(withoutEmoji) ||
      (emojiLed && next && withoutEmoji.length <= 30 && !/[–—-]\s|[.!]$/.test(withoutEmoji));
    if (isHeading) {
      blocks.push({ type: "heading", text: withoutEmoji });
      underHeading = true;
      return;
    }
    // Emoji-led feature lines ("📺 HD Smart Streaming – ...") are points; full sentences stay text.
    if (underHeading || (emojiLed && !/[.!]$/.test(withoutEmoji))) {
      pushItem(withoutEmoji);
      return;
    }
    blocks.push({ type: "text", text: line });
  });

  // Three or more one-line paragraphs in a row (after the intro) read better as points.
  const merged = [];
  for (let i = 0; i < blocks.length; i++) {
    let j = i;
    while (j < blocks.length && blocks[j].type === "text" && j > 0) j++;
    if (j - i >= 3) {
      merged.push({ type: "list", items: blocks.slice(i, j).map((b) => b.text) });
      i = j - 1;
    } else {
      merged.push(blocks[i]);
    }
  }
  return merged;
}

export default function ProductDescription({ text }) {
  const blocks = parseDescription(text);
  if (!blocks.length) return null;

  return (
    <div className="rk-desc">
      <style>{css}</style>
      {blocks.map((block, i) => {
        if (block.type === "heading") return <h3 key={i} className="rk-desc-h">{block.text}</h3>;
        if (block.type === "list") {
          return (
            <ul key={i} className="rk-desc-list">
              {block.items.map((item, j) => (
                <li key={j}>
                  <Check size={15} strokeWidth={3} className="rk-desc-tick" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          );
        }
        return <p key={i} className={i === 0 ? "rk-desc-p rk-desc-intro" : "rk-desc-p"}>{block.text}</p>;
      })}
    </div>
  );
}

const css = `
.rk-desc { color: #555; font-size: 14px; line-height: 1.6; margin: 0 0 16px; }
.rk-desc-p { margin: 0 0 8px; }
.rk-desc-intro { color: #222; font-weight: 600; }
.rk-desc-h { font-size: 14px; font-weight: 800; color: #111; margin: 14px 0 6px; letter-spacing: -0.1px; }
.rk-desc-list { list-style: none; margin: 0 0 8px; padding: 0; display: grid; gap: 6px; }
.rk-desc-list li { display: flex; align-items: flex-start; gap: 8px; }
.rk-desc-tick { flex-shrink: 0; margin-top: 3px; color: #16a34a; }
`;
