// Muse アーティファクト版で使っていた @hatch/space-sdk/client のうち、
// このアプリが使う3つだけを Vercel 版向けに置き換えるシム。
// vite.config.ts の alias で "@hatch/space-sdk/client" がここに向く。

import { createElement, type ReactNode } from "react";

/** 写真ファイルを { dataBase64, mimeType } に変換する。 */
export function fileToBase64(
  file: File,
): Promise<{ dataBase64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("ファイルの読み込みに失敗しました"));
    reader.onload = () => {
      const result = reader.result as string;
      const comma = result.indexOf(",");
      resolve({
        dataBase64: comma >= 0 ? result.slice(comma + 1) : result,
        mimeType: file.type || "image/jpeg",
      });
    };
    reader.readAsDataURL(file);
  });
}

let failureNoticeText = "うまく保存できませんでした。";

/** 保存失敗時に出す文言を登録する（アーティファクト版SDK互換）。 */
export function setFailureNoticeText(fn: () => string): void {
  try {
    failureNoticeText = fn();
  } catch {
    // keep default
  }
}

export function getFailureNoticeText(): string {
  return failureNoticeText;
}

/** ノッチ等のセーフエリア上部にかぶるグラデーション（SDK互換の簡易版）。 */
export function SafeAreaTopScrim(props: {
  backgroundColor?: string;
  children?: ReactNode;
}) {
  return createElement("div", {
    "aria-hidden": true,
    style: {
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      height: "env(safe-area-inset-top, 0px)",
      backgroundColor: props.backgroundColor || "transparent",
      zIndex: 50,
      pointerEvents: "none",
    },
  });
}
