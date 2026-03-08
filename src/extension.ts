import * as vscode from "vscode";
import { updateDecorations } from "./highlighter";

export function activate(context: vscode.ExtensionContext) {
  let timeout: NodeJS.Timeout | undefined = undefined;
  function triggerUpdateDecorations(editor: vscode.TextEditor) {
    if (timeout) {
      clearTimeout(timeout);
    }
    timeout = setTimeout(() => {
      updateDecorations(editor);
    }, 250);
  }

  let activeEditor = vscode.window.activeTextEditor;

  if (activeEditor) {
    triggerUpdateDecorations(activeEditor);
  }

  vscode.window.onDidChangeActiveTextEditor(
    (editor) => {
      activeEditor = editor;
      if (editor) {
        triggerUpdateDecorations(editor);
      }
    },
    null,
    context.subscriptions,
  );

  vscode.workspace.onDidChangeTextDocument(
    (event) => {
      if (activeEditor && event.document === activeEditor.document) {
        triggerUpdateDecorations(activeEditor);
      }
    },
    null,
    context.subscriptions,
  );

  vscode.workspace.onDidChangeConfiguration(
    (event) => {
      if (event.affectsConfiguration("promptTokenizer")) {
        if (activeEditor) {
          triggerUpdateDecorations(activeEditor);
        }
      }
    },
    null,
    context.subscriptions,
  );
}

export function deactivate() {}
