# LLM Tokenizer Highlight

Syntax highlights AI prompt tokens in template literals for VS Code.

![Example](assets/example.png)

## Installation

1. Go to the [Releases page](https://github.com/jakzo/tokenizer-vscode/releases) and download the `.vsix` file from the latest release.
2. Open VS Code.
3. Open the Extensions view (`Ctrl+Shift+X` or `Cmd+Shift+X`).
4. Click the `...` (More Actions) menu at the top right of the Extensions view.
5. Select **Install from VSIX...**
6. Locate and select the `.vsix` file you downloaded.

## Usage

Define a tagged template function named `prompt` (or your configured function name) and use it to construct your LLM prompts.

For example, you can define a simple passthrough function like this:

```typescript
const prompt = (strings: TemplateStringsArray, ...values: any[]) =>
  strings.reduce((acc, part, i) => acc + values[i - 1] + part);

const subject = "cats";
const myPrompt = prompt`Tell me a joke about ${subject} and make it funny!`;
```

The extension will automatically syntax highlight the tokens within the template string and display the token count.

## Features

- Highlights consecutive tokens with cycling colors.
- Displays a token count next to each prompt.
- Allows configuration of the prompt function name, token set, and highlight opacity via extension settings.

## Extension Settings

This extension contributes the following settings:

- `promptTokenizer.functionName`: The name of the tagged template function to highlight (e.g. `prompt` for \`prompt\`...\`\`). (Default: `prompt`)
- `promptTokenizer.tokenSet`: The BPE token encoding to use. Options: `o200k_base`, `o200k_harmony`, `cl100k_base`, `p50k_base`, `r50k_base`. (Default: `o200k_base`)
- `promptTokenizer.highlightOpacity`: Opacity of the token highlight background colors (0–1). (Default: `0.1`)
