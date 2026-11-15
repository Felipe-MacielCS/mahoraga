import { describe, expect, it } from "vitest";
import { htmlToText } from "@/lib/jobs/html-to-text";

// FR-007, research.md §R4: postings are stored and shown as plain text only.

describe("htmlToText", () => {
  it("turns block tags and <br> into line breaks", () => {
    expect(htmlToText("<h2>Role</h2><p>First line<br>second line</p><div>Third</div>")).toBe("Role\n\nFirst line\nsecond line\n\nThird");
  });

  it("turns list items into dashes", () => {
    expect(htmlToText("<ul><li>TypeScript</li><li>SQL</li></ul>")).toBe("- TypeScript\n- SQL");
  });

  it("removes script and style elements with their content", () => {
    const out = htmlToText('<p>Hi</p><script>alert("x")</script><style>p{color:red}</style><SCRIPT type="x">bad()</SCRIPT>');
    expect(out).toBe("Hi");
  });

  it("drops every other tag and keeps the text", () => {
    expect(htmlToText('<p><strong>Bold</strong> and <a href="https://example.test" onclick="x()">link</a></p>')).toBe("Bold and link");
  });

  it("decodes named and numeric entities", () => {
    expect(htmlToText("<p>Caf&eacute; &amp; tea &#8211; &#x2014; &quot;yes&quot; &nbsp;&lt;b&gt;</p>")).toBe('Café & tea – — "yes" <b>');
  });

  it("decodes double-escaped Greenhouse content", () => {
    expect(htmlToText("&lt;p&gt;Hello &amp;amp; welcome&lt;/p&gt;&lt;script&gt;x()&lt;/script&gt;")).toBe("Hello & welcome");
  });

  it("leaves decoded angle brackets as text, never as tags", () => {
    expect(htmlToText("<p>Use &lt;script&gt; carefully</p>")).toBe("Use <script> carefully");
  });

  it("collapses runs of blank lines and trims", () => {
    expect(htmlToText("\n\n<p>One</p>\n\n\n\n<p></p><p>Two</p>   \n")).toBe("One\n\nTwo");
  });

  it("handles plain text unchanged", () => {
    expect(htmlToText("Just text.\nSecond line.")).toBe("Just text.\nSecond line.");
  });
});
