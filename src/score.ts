import * as fs from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import parser from "rss-parser";

/**
 * 配信済みキャッシュを読み込む
 * - path が undefined、またはファイルが存在しない場合は undefined(初期起動扱い)
 * - 読み込み・パースに失敗した場合は reject
 */
export async function loadCacheFile(
  path: string | undefined,
): Promise<parser.Output<parser.Item> | undefined> {
  if (path === undefined || !fs.existsSync(path)) {
    return undefined;
  }
  return new parser().parseString(fs.readFileSync(path, "utf-8"));
}

/** 指定ミリ秒待機する関数。テストでは仮想時刻を進める偽物を渡す */
export type Sleep = (milliseconds: number) => Promise<void>;

/** はてなAPIへの配慮として、リクエスト間に設ける最小間隔 */
export const REQUEST_INTERVAL_MS = 3000;

/** 応答の無いAPIでジョブが止まり続けないよう、1リクエストの上限時間を設ける */
const REQUEST_TIMEOUT_MS = 30_000;

const defaultSleep: Sleep = (milliseconds) => delay(milliseconds);

export interface ScoreApi {
  fetch(links: ReadonlySet<string>): Promise<ReadonlyMap<string, number>>;
}

/**
 * 配列を size 件ずつのチャンクに分割する純粋関数。
 * 空配列は空の配列を返す。最後のチャンクは size 未満になることがある。
 */
function chunk<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    result.push(items.slice(i, i + size));
  }
  return result;
}

/**
 * はてなブックマーク件数APIのレスポンスを検証する。
 * 「文字列キー → 整数値」のオブジェクトでなければ Error を投げる。
 */
export function parseHatenaCounts(json: unknown): Map<string, number> {
  if (typeof json !== "object" || json === null || Array.isArray(json)) {
    throw new Error("Invalid response: expected an object of counts");
  }
  const counts = new Map<string, number>();
  for (const [key, value] of Object.entries(json)) {
    if (typeof value !== "number" || !Number.isInteger(value)) {
      throw new Error(
        `Invalid response: count for "${key}" is not an integer: ${String(value)}`,
      );
    }
    counts.set(key, value);
  }
  return counts;
}

export class HatenaCounts implements ScoreApi {
  private readonly sleep: Sleep;

  constructor(sleep: Sleep = defaultSleep) {
    this.sleep = sleep;
  }

  /**
   * リクエストは並列にせず逐次実行する。
   * 各リクエストの前に REQUEST_INTERVAL_MS 待機する。
   */
  public async fetch(
    links: ReadonlySet<string>,
  ): Promise<ReadonlyMap<string, number>> {
    const url = "https://bookmark.hatenaapis.com/count/entries";
    const result = new Map<string, number>();
    const paramsList = HatenaCounts.buildParamsList(links);
    for (const params of paramsList) {
      await this.sleep(REQUEST_INTERVAL_MS);
      const response = await fetch(`${url}?${params.toString()}`, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        throw new Error(`${response.status}\t${url}`);
      }
      const counts = parseHatenaCounts(await response.json());
      for (const [link, count] of counts) {
        result.set(link, count);
      }
    }
    return result;
  }

  protected static buildParamsList(
    links: ReadonlySet<string>,
  ): readonly URLSearchParams[] {
    return chunk(Array.from(links), 50).map(
      (urls) =>
        new URLSearchParams(urls.map((l) => ["url", l] as [string, string])),
    );
  }
}
