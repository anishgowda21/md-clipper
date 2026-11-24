import { describe, expect, test } from "bun:test";
import { createTurndown } from "./turndown";

describe("createTurndown GFM & code block rules", () => {
  const td = createTurndown();

  test("converts tables with thead, alignment, pipes, multiline cells, and colspan", () => {
    const html = `
      <table>
        <thead>
          <tr>
            <th align="left">Feature</th>
            <th style="text-align: center">Status</th>
            <th align="right">Notes</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><code>a | b</code></td>
            <td><strong>Done</strong></td>
            <td><p>Line 1</p><p>Line 2</p></td>
          </tr>
          <tr>
            <td colspan="2">Spanned</td>
            <td>End</td>
          </tr>
        </tbody>
      </table>
    `;

    expect(td.turndown(html)).toBe(
      [
        "| Feature | Status | Notes |",
        "| :--- | :---: | ---: |",
        "| `a \\| b` | **Done** | Line 1<br>Line 2 |",
        "| Spanned |  | End |",
      ].join("\n"),
    );
  });

  test("converts tables without thead when first row is all th", () => {
    const html = `
      <table>
        <tr><th>Name</th><th>Role</th></tr>
        <tr><td>Ada</td><td>Engineer</td></tr>
      </table>
    `;

    expect(td.turndown(html)).toBe(
      ["| Name | Role |", "| --- | --- |", "| Ada | Engineer |"].join("\n"),
    );
  });

  test("preserves key-value tables with row headers without promoting row 0 to column header", () => {
    const html = `
      <table>
        <tr><th>Author</th><td>Ada</td></tr>
        <tr><th>Year</th><td>2026</td></tr>
      </table>
    `;

    expect(td.turndown(html)).toBe(
      [
        "|  |  |",
        "| --- | --- |",
        "| Author | Ada |",
        "| Year | 2026 |",
      ].join("\n"),
    );
  });

  test("converts strikethrough elements while keeping outer whitespace outside markers", () => {
    expect(td.turndown("<p>Keep <del>old</del>, <s>wrong</s>, and <strike> removed </strike> text.</p>")).toBe(
      "Keep ~~old~~, ~~wrong~~, and ~~removed~~ text.",
    );
  });

  test("converts GFM task lists including GitHub paragraph-wrapped checkboxes", () => {
    const html = `
      <ul>
        <li><input type="checkbox" checked> Ship tables</li>
        <li><p><input type="checkbox"> Add preview</p></li>
      </ul>
    `;

    expect(td.turndown(html)).toBe("- [x] Ship tables\n- [ ] Add preview");
  });

  test("detects fenced code block languages from language-*, lang-*, data-lang, and parent wrapper", () => {
    expect(
      td.turndown('<pre><code class="lang-ts">const x = 1;</code></pre>'),
    ).toBe("```ts\nconst x = 1;\n```");

    expect(
      td.turndown(
        '<div class="highlight highlight-source-python"><pre>def hi():\n    return 1</pre></div>',
      ),
    ).toBe("```python\ndef hi():\n    return 1\n```");

    expect(
      td.turndown(
        '<pre data-language="bash"><button>Copy</button><code>echo hi</code></pre>',
      ),
    ).toBe("```bash\necho hi\n```");
  });

  test("expands fence length when code contains triple backticks", () => {
    const html =
      '<pre><code class="language-markdown">```js\nconsole.log(1)\n```</code></pre>';
    expect(td.turndown(html)).toBe(
      "````markdown\n```js\nconsole.log(1)\n```\n````",
    );
  });

  test("respects includeImages and includeLinks output toggles", () => {
    const html =
      '<p>See <a href="https://example.com">the guide</a> and <img src="https://example.com/a.png" alt="Chart">.</p>';

    expect(
      createTurndown({ includeImages: false, includeLinks: true }).turndown(
        html,
      ),
    ).toBe("See [the guide](https://example.com) and .");

    expect(
      createTurndown({ includeImages: true, includeLinks: false }).turndown(
        html,
      ),
    ).toBe("See the guide and ![Chart](https://example.com/a.png).");

    expect(
      createTurndown({ includeImages: false, includeLinks: false }).turndown(
        html,
      ),
    ).toBe("See the guide and .");
  });
});
