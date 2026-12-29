import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { expect } from "chai";
import {
  HatenaCounts,
  parseHatenaCounts,
  REQUEST_INTERVAL_MS,
} from "../src/score.ts";

describe("parseHatenaCounts", () => {
  it("文字列キー → 整数値のオブジェクトを Map にする", () => {
    expect(parseHatenaCounts({ a: 0, b: 3 })).to.deep.equal(
      new Map([
        ["a", 0],
        ["b", 3],
      ]),
    );
  });

  it("空オブジェクトは空の Map にする", () => {
    expect(parseHatenaCounts({}).size).to.equal(0);
  });

  for (const json of [null, undefined, [], "x", 1]) {
    it(`オブジェクトでない値 ${JSON.stringify(json)} はエラー`, () => {
      expect(() => parseHatenaCounts(json)).to.throw(Error);
    });
  }

  for (const value of [1.5, "1", null, Number.NaN, true]) {
    it(`整数でない値 ${String(value)} を含むとエラー`, () => {
      expect(() => parseHatenaCounts({ a: 1, b: value })).to.throw('"b"');
    });
  }
});

describe("HatenaCounts.fetch", () => {
  /** 呼び出しを記録する偽の fetch と sleep を作る */
  function createFakes(respond: (params: URLSearchParams) => unknown) {
    const calls: string[] = [];
    const fetcher: typeof fetch = async (input) => {
      const params = new URL(input.toString()).searchParams;
      calls.push(`get:${params.getAll("url").length}`);
      return Response.json(respond(params));
    };
    const sleep = async (milliseconds: number) => {
      calls.push(`sleep:${milliseconds}`);
    };
    return { calls, fetcher, sleep };
  }

  it("取得対象が無ければリクエストしない", async (t) => {
    const { calls, fetcher, sleep } = createFakes(() => ({}));
    t.mock.method(globalThis, "fetch", fetcher);
    const result = await new HatenaCounts(sleep).fetch(new Set());
    expect(result.size).to.equal(0);
    expect(calls).to.deep.equal([]);
  });

  it("各リクエストの前に間隔を空けて逐次リクエストする", async (t) => {
    const { calls, fetcher, sleep } = createFakes(() => ({}));
    t.mock.method(globalThis, "fetch", fetcher);
    const links = new Set([...Array(120).keys()].map(String));
    await new HatenaCounts(sleep).fetch(links);
    expect(calls).to.deep.equal([
      `sleep:${REQUEST_INTERVAL_MS}`,
      "get:50",
      `sleep:${REQUEST_INTERVAL_MS}`,
      "get:50",
      `sleep:${REQUEST_INTERVAL_MS}`,
      "get:20",
    ]);
  });

  it("全リクエストの結果を1つの Map にまとめる", async (t) => {
    const { fetcher, sleep } = createFakes((params) =>
      Object.fromEntries(params.getAll("url").map((url) => [url, url.length])),
    );
    t.mock.method(globalThis, "fetch", fetcher);
    const links = new Set([...Array(60).keys()].map(String));
    const result = await new HatenaCounts(sleep).fetch(links);
    expect(result.size).to.equal(60);
    expect(result.get("7")).to.equal(1);
    expect(result.get("59")).to.equal(2);
  });

  it("不正なレスポンスはエラーとして伝える", async (t) => {
    const { fetcher, sleep } = createFakes(() => ({ a: "1" }));
    t.mock.method(globalThis, "fetch", fetcher);
    await assert.rejects(
      new HatenaCounts(sleep).fetch(new Set(["a"])),
      /not an integer/,
    );
  });
});
