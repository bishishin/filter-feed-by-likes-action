/**
 * actionのエントリーポイント
 * action環境に依存する実装もここで注入する
 */
import * as fs from "node:fs";
import { inspect } from "node:util";
import * as core from "@actions/core";
import type * as gen from "feed";
import parser from "rss-parser";
import {
  type ActionEnvironment,
  type ActionInputs,
  FeedGenerator,
} from "./generate.ts";
import { HatenaCounts, loadCacheFile } from "./score.ts";

async function main(
  env: ActionEnvironment,
  inputs: ActionInputs,
): Promise<gen.Feed> {
  const origFeed = await new parser().parseString(
    fs.readFileSync(inputs.originalPath, "utf-8"),
  );
  const cacheFeed = await loadCacheFile(inputs.cachePath);
  const feed = await new FeedGenerator(
    env,
    inputs,
    new HatenaCounts(),
  ).generate(origFeed, cacheFeed);
  fs.writeFileSync(inputs.outputPath, feed.atom1());
  return feed;
}
/**
 * cause を辿ってエラーメッセージを連結する
 * fetch の失敗は message が "fetch failed" だけで、本当の原因(DNS解決失敗など)は cause に入るため
 */
function describeError(error: unknown): string {
  const messages: string[] = [];
  let current: unknown = error;
  // 循環参照に備えて辿る深さを制限する
  for (let depth = 0; depth < 5 && current !== undefined; depth++) {
    if (!(current instanceof Error)) {
      messages.push(String(current));
      break;
    }
    messages.push(current.message);
    current = current.cause;
  }
  return messages.join(": ");
}

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.length === 0) {
    throw new Error(`Required environment variable ${name} is missing`);
  }
  return value;
}

async function run(): Promise<void> {
  const env = {
    repositoryOwner: requiredEnv("GITHUB_REPOSITORY_OWNER"),
    repositoryId: requiredEnv("GITHUB_REPOSITORY_ID"),
    actionRepository: requiredEnv("GITHUB_ACTION_REPOSITORY"),
  };
  const inputs = {
    originalPath: requiredEnv("INPUT_ORIGINAL"),
    cachePath: process.env.INPUT_CACHE || undefined,
    outputPath: requiredEnv("INPUT_OUTPUT"),
    threshold: Number(process.env.INPUT_THRESHOLD),
  };
  await main(env, inputs);
}

run().catch((error: unknown) => {
  core.setFailed(describeError(error));
  // スタックトレースを含む詳細はデバッグログ(ACTIONS_STEP_DEBUG)で確認できるようにする
  core.debug(inspect(error));
});
