"use client";

import ReactDiffViewer, { DiffMethod } from "react-diff-viewer-continued";
import { useMemo } from "react";

interface DiffViewerProps {
  oldCode: string;
  newCode: string;
  fileName: string;
  splitView?: boolean;
}

const darkStyles = {
  variables: {
    dark: {
      diffViewerBackground: "#0a0a0a",
      diffViewerColor: "#e4e4e7",
      addedBackground: "#052e16",
      addedColor: "#4ade80",
      removedBackground: "#350a0a",
      removedColor: "#f87171",
      wordAddedBackground: "#065f46",
      wordRemovedBackground: "#7f1d1d",
      addedGutterBackground: "#052e16",
      removedGutterBackground: "#350a0a",
      gutterBackground: "#0a0a0a",
      gutterBackgroundDark: "#0a0a0a",
      highlightBackground: "#1a1a2e",
      highlightGutterBackground: "#1a1a2e",
      codeFoldGutterBackground: "#18181b",
      codeFoldBackground: "#18181b",
      emptyLineBackground: "#0a0a0a",
      gutterColor: "#52525b",
      addedGutterColor: "#4ade80",
      removedGutterColor: "#f87171",
      codeFoldContentColor: "#a1a1aa",
      diffViewerTitleBackground: "#18181b",
      diffViewerTitleColor: "#a1a1aa",
      diffViewerTitleBorderColor: "#27272a",
    },
  },
  line: {
    padding: "2px 10px",
    fontSize: "13px",
    fontFamily:
      "var(--font-geist-mono), ui-monospace, SFMono-Regular, monospace",
  },
  gutter: {
    padding: "0 10px",
    minWidth: "40px",
    fontSize: "12px",
    fontFamily:
      "var(--font-geist-mono), ui-monospace, SFMono-Regular, monospace",
  },
  contentText: {
    fontFamily:
      "var(--font-geist-mono), ui-monospace, SFMono-Regular, monospace",
  },
};

export function DiffViewer({
  oldCode,
  newCode,
  fileName,
  splitView = true,
}: DiffViewerProps) {
  const styles = useMemo(() => darkStyles, []);

  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <div className="border-b border-border bg-card px-3 py-2 font-mono text-xs text-muted-foreground">
        {fileName}
      </div>
      <ReactDiffViewer
        oldValue={oldCode}
        newValue={newCode}
        splitView={splitView}
        useDarkTheme
        styles={styles}
        compareMethod={DiffMethod.WORDS}
        leftTitle="Before (vulnerable)"
        rightTitle="After (fixed)"
      />
    </div>
  );
}
