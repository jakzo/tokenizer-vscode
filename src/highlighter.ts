import * as vscode from "vscode";
import * as cl100k from "gpt-tokenizer/encoding/cl100k_base";
import * as o200k from "gpt-tokenizer/encoding/o200k_base";
import * as o200k_harmony from "gpt-tokenizer/encoding/o200k_harmony";
import * as p50k from "gpt-tokenizer/encoding/p50k_base";
import * as r50k from "gpt-tokenizer/encoding/r50k_base";

// Base colors (without alpha) to cycle through for token highlights
const baseColors = [
  "rgb(107, 64, 216)",
  "rgb(104, 196, 126)",
  "rgb(239, 65, 70)",
  "rgb(39, 181, 234)",
  "rgb(242, 143, 63)",
].map((c) => c.match(/\d+/g)!.map(Number));

// Cache decoration types so we only recreate them when opacity actually changes
let currentOpacity = -1;
let tokenDecorations: vscode.TextEditorDecorationType[] = [];
let countDecorationType: vscode.TextEditorDecorationType | undefined;

function getDecorationTypes(opacity: number): {
  tokenDecs: vscode.TextEditorDecorationType[];
  countDec: vscode.TextEditorDecorationType;
} {
  if (opacity !== currentOpacity) {
    // Dispose old types before creating new ones
    tokenDecorations.forEach((d) => d.dispose());
    countDecorationType?.dispose();

    tokenDecorations = baseColors.map(([r, g, b]) =>
      vscode.window.createTextEditorDecorationType({
        backgroundColor: `rgba(${r}, ${g}, ${b}, ${opacity})`,
        borderRadius: "2px",
      }),
    );
    countDecorationType = vscode.window.createTextEditorDecorationType({});
    currentOpacity = opacity;
  }
  return { tokenDecs: tokenDecorations, countDec: countDecorationType! };
}

function getTokenizer(setId: string) {
  switch (setId) {
    case "o200k_base":
      return o200k;
    case "o200k_harmony":
      return o200k_harmony;
    case "p50k_base":
      return p50k;
    case "r50k_base":
      return r50k;
    case "cl100k_base":
      return cl100k;
    default:
      return o200k;
  }
}

/**
 * Parse a raw template string (the source text between backticks) and produce:
 * - `decoded`: the string as it would appear at runtime (escapes resolved, interpolations omitted)
 * - `sourceOffsets`: for each char index in `decoded`, its byte offset in `raw`
 *
 * Interpolations (${...}) are entirely skipped — they do not contribute tokens.
 * Escape sequences are decoded to their runtime character but mapped back to their
 * source offset so that decorations land in the right place.
 */
function parseTemplateString(raw: string): {
  decoded: string;
  sourceOffsets: number[];
} {
  const decodedChars: string[] = [];
  const sourceOffsets: number[] = [];

  let i = 0;
  while (i < raw.length) {
    if (raw[i] === "$" && raw[i + 1] === "{") {
      // Skip entire ${...} interpolation, handling nested braces
      i += 2; // skip '${'
      let depth = 1;
      while (i < raw.length && depth > 0) {
        if (raw[i] === "{") {
          depth++;
        } else if (raw[i] === "}") {
          depth--;
        }
        i++;
      }
      // Do not add anything to decoded — pretend it isn't there
    } else if (raw[i] === "\\") {
      // Escape sequence — decode to runtime char, record the escape start offset
      const escStart = i;
      i++; // consume backslash
      if (i >= raw.length) {
        break;
      }
      let ch: string;
      switch (raw[i]) {
        case "n":
          ch = "\n";
          i++;
          break;
        case "r":
          ch = "\r";
          i++;
          break;
        case "t":
          ch = "\t";
          i++;
          break;
        case "0":
          ch = "\0";
          i++;
          break;
        case "\\":
          ch = "\\";
          i++;
          break;
        case "`":
          ch = "`";
          i++;
          break;
        case "$":
          ch = "$";
          i++;
          break;
        case "u": {
          i++;
          if (raw[i] === "{") {
            const end = raw.indexOf("}", i);
            if (end === -1) {
              ch = "";
              break;
            }
            ch = String.fromCodePoint(parseInt(raw.slice(i + 1, end), 16));
            i = end + 1;
          } else {
            ch = String.fromCharCode(parseInt(raw.slice(i, i + 4), 16));
            i += 4;
          }
          break;
        }
        case "x": {
          i++;
          ch = String.fromCharCode(parseInt(raw.slice(i, i + 2), 16));
          i += 2;
          break;
        }
        default:
          ch = raw[i];
          i++;
      }
      for (const c of ch) {
        decodedChars.push(c);
        sourceOffsets.push(escStart);
      }
    } else {
      decodedChars.push(raw[i]);
      sourceOffsets.push(i);
      i++;
    }
  }

  return { decoded: decodedChars.join(""), sourceOffsets };
}

export function updateDecorations(editor: vscode.TextEditor) {
  if (!editor) {
    return;
  }

  const doc = editor.document;
  if (
    ![
      "javascript",
      "typescript",
      "javascriptreact",
      "typescriptreact",
    ].includes(doc.languageId)
  ) {
    return;
  }

  const config = vscode.workspace.getConfiguration("promptTokenizer");
  const functionName = config.get<string>("functionName", "prompt");
  const tokenSet = config.get<string>("tokenSet", "cl100k_base");
  const opacity = config.get<number>("highlightOpacity", 0.1);
  const tokenizer = getTokenizer(tokenSet);
  const { tokenDecs, countDec } = getDecorationTypes(opacity);

  const text = doc.getText();

  // Match the full tagged template. We use a manual scan for the inner content
  // so we can properly skip nested `${}` blocks.
  const tagRegex = new RegExp("\\b" + functionName + "\\s*\\`", "g");

  const tokenRanges: vscode.Range[][] = Array.from(
    { length: baseColors.length },
    () => [],
  );
  const countRanges: vscode.DecorationOptions[] = [];

  let tagMatch;
  while ((tagMatch = tagRegex.exec(text)) !== null) {
    const innerStart = tagMatch.index + tagMatch[0].length; // index just after opening backtick

    // Manually scan to find the matching closing backtick, handling escapes and interpolations
    let rawInner = "";
    let i = innerStart;
    while (i < text.length) {
      if (text[i] === "`") {
        break; // Found closing backtick
      } else if (text[i] === "\\") {
        rawInner += text[i] + (text[i + 1] ?? "");
        i += 2;
      } else if (text[i] === "$" && text[i + 1] === "{") {
        // Capture the entire ${...} into rawInner so offsets are preserved
        let depth = 1;
        rawInner += text[i] + text[i + 1]; // '${'
        i += 2;
        while (i < text.length && depth > 0) {
          if (text[i] === "{") {
            depth++;
          } else if (text[i] === "}") {
            depth--;
          }
          rawInner += text[i];
          i++;
        }
      } else {
        rawInner += text[i];
        i++;
      }
    }

    if (i >= text.length) {
      continue;
    } // unclosed template literal — skip

    const startPos = doc.positionAt(tagMatch.index);

    const { decoded, sourceOffsets } = parseTemplateString(rawInner);
    const tokens = tokenizer.encode(decoded);
    const count = tokens.length;

    countRanges.push({
      range: new vscode.Range(startPos, startPos),
      renderOptions: {
        before: {
          contentText: `[${count} tokens]`,
          color: new vscode.ThemeColor("editorLineNumber.foreground"),
          margin: "0 4px 0 0",
        },
      },
    });

    // Map each token back to source positions
    let decodedCharIdx = 0;
    let colorIndex = 0;

    for (const token of tokens) {
      const tokenStr = tokenizer.decode([token]);
      const tokenDecodedLen = tokenStr.length;

      if (decodedCharIdx >= sourceOffsets.length) {
        break;
      }

      const srcStart = innerStart + sourceOffsets[decodedCharIdx];

      const nextDecodedIdx = decodedCharIdx + tokenDecodedLen;
      let srcEnd: number;
      if (nextDecodedIdx < sourceOffsets.length) {
        srcEnd = innerStart + sourceOffsets[nextDecodedIdx];
      } else {
        // Last decoded char: extend to the end of rawInner
        srcEnd = innerStart + rawInner.length;
      }

      if (srcEnd > srcStart) {
        tokenRanges[colorIndex].push(
          new vscode.Range(doc.positionAt(srcStart), doc.positionAt(srcEnd)),
        );
        colorIndex = (colorIndex + 1) % baseColors.length;
      }

      decodedCharIdx += tokenDecodedLen;
    }
  }

  editor.setDecorations(countDec, countRanges);
  for (let i = 0; i < baseColors.length; i++) {
    editor.setDecorations(tokenDecs[i], tokenRanges[i]);
  }
}
