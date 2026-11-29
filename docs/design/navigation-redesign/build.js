// Inlines src/common.{css,js} into each template -> self-contained HTML (open directly in a browser).
// Usage: node docs/design/navigation-redesign/build.js
const fs = require("fs"), path = require("path");
const dir = __dirname, src = p => fs.readFileSync(path.join(dir, "src", p), "utf8");
const css = src("common.css"), js = src("common.js");
const out = { "a.template.html": "idea-A-dual-rail-context-panel.html", "b.template.html": "idea-B-top-mega-menu.html" };
for (const [t, o] of Object.entries(out)) {
  const html = src(t).replace("/*COMMON_CSS*/", () => css).replace("/*COMMON_JS*/", () => js);
  fs.writeFileSync(path.join(dir, o), html);
  console.log("built", o, (html.length / 1024).toFixed(1) + " KB");
}
