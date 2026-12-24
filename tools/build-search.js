/* 生成全站搜索索引：node build-search.js <站点目录>
 * 输出 assets/search-index.js：window.IP_SEARCH_INDEX = [{p,a,t,x,s}...]
 *   p 页面  a 锚点  t 标题  x 摘要  s 所属分区（显示用）
 */
const fs = require("fs");
const path = require("path");

const site = process.argv[2] || ".";
const PAGE = {
    "index.html": "首页",
    "knowledge.html": "知识点",
    "handwrite.html": "手写细节",
    "concepts.html": "简答题",
    "exams.html": "真题精解",
    "exam-2025.html": "2025 卷",
    "exam-2024.html": "2024 卷",
    "exam-2023.html": "2023 卷",
    "rubric.html": "评分细则",
    "glossary.html": "术语表",
    "slides.html": "12 讲课件"
};

const strip = s => s
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const out = [];

function pushPage(page, anchor, title, body, section)
{
    const t = strip(title);
    let x = strip(body);

    // 摘要里去掉开头的标题，避免和上面的标题重复
    if (t && x.toLowerCase().startsWith(t.toLowerCase())) x = x.slice(t.length).trim();
    if (!t || x.length < 4) return;

    out.push({
        p: page,
        a: anchor || "",
        t: t.slice(0, 90),
        x: x.slice(0, 150),
        s: section || PAGE[page] || page
    });
}

function byHeading(html, page, re)
{
    const marks = [];
    let m;
    while ((m = re.exec(html))) marks.push({ i: m.index, id: m[1], title: m[2] });
    for (let k = 0; k < marks.length; k++)
    {
        const end = k + 1 < marks.length ? marks[k + 1].i : html.length;
        pushPage(page, marks[k].id, marks[k].title, html.slice(marks[k].i, end));
    }
}

function byAnchorBlock(html, page, marker, titleRe, sectionFromTitle)
{
    const idx = [];
    let m;
    const re = new RegExp(marker, "g");
    while ((m = re.exec(html))) idx.push({ i: m.index, id: m[1] });
    for (let k = 0; k < idx.length; k++)
    {
        const end = k + 1 < idx.length ? idx[k + 1].i : html.length;
        const chunk = html.slice(idx[k].i, end);
        const tm = chunk.match(titleRe);
        pushPage(page, idx[k].id, tm ? tm[1] : "", chunk, sectionFromTitle ? strip(tm ? tm[1] : "").slice(0, 30) : null);
    }
}

for (const f of fs.readdirSync(site).filter(x => x.endsWith(".html")).sort())
{
    const html = fs.readFileSync(path.join(site, f), "utf8");

    if (f === "knowledge.html" || f === "handwrite.html")
    {
        byAnchorBlock(html, f, '<section class="lecture" id="([^"]+)"', /<h2[^>]*>([\s\S]*?)<\/h2>/, true);
    }
    else if (f === "concepts.html")
    {
        const idx = [];
        let m;
        const re = /<details class="qa" id="([^"]+)"/g;
        while ((m = re.exec(html))) idx.push({ i: m.index, id: m[1] });
        for (let k = 0; k < idx.length; k++)
        {
            const end = k + 1 < idx.length ? idx[k + 1].i : html.length;
            const chunk = html.slice(idx[k].i, end);
            const qm = chunk.match(/<span class="qa-q">([\s\S]*?)<\/span>/);
            const mm = chunk.match(/<span class="qa-meta">([\s\S]*?)<\/span>/);
            const q = qm ? strip(qm[1]) : "";
            pushPage(f, idx[k].id, q, chunk, "简答题 · " + (mm ? strip(mm[1]) : ""));
        }
    }
    else if (/^exam-\d{4}\.html$/.test(f))
    {
        byAnchorBlock(html, f, '<div class="sub" id="([^"]+)"', /<h3[^>]*>([\s\S]*?)<\/h3>/, true);
    }
    else if (f === "slides.html")
    {
        // 课件页：按讲分节，每节一条
        const idx = [];
        let m;
        const re = /<section class="deck" id="([^"]+)">/g;
        while ((m = re.exec(html))) idx.push({ i: m.index, id: m[1] });
        for (let k = 0; k < idx.length; k++)
        {
            const end = k + 1 < idx.length ? idx[k + 1].i : html.length;
            const chunk = html.slice(idx[k].i, end);
            const hm = chunk.match(/<h2>([\s\S]*?)<\/h2>/);
            const title = hm ? strip(hm[1]) : "";
            pushPage(f, idx[k].id, title, "12 讲课件 · " + title + "（点击打开课件原页）", "12 讲课件");
        }
    }
    else if (f === "glossary.html")
    {
        // 术语：按条目索引，锚点指向所在的组（g1..g8）
        const parts = html.split(/<h2 id="(g\d+)"[^>]*>/);
        for (let i = 1; i < parts.length; i += 2)
        {
            const anchor = parts[i];
            const body = parts[i + 1] || "";
            const termRe = /<div class="term">([\s\S]*?)<\/div>\s*<\/div>/g;
            let m;
            while ((m = termRe.exec(body)))
            {
                const chunk = m[1];
                const en = chunk.match(/<span class="term-en">([\s\S]*?)<\/span>/);
                const cn = chunk.match(/<span class="term-cn">([\s\S]*?)<\/span>/);
                const t = (en ? strip(en[1]) : "") + " " + (cn ? strip(cn[1]) : "");
                pushPage(f, anchor, t, chunk, "术语表");
            }
        }
    }
    else
    {
        // index / exams / rubric：按 h2 分节
        byHeading(html, f, /<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g);
    }
}

const js = "window.IP_SEARCH_INDEX = " + JSON.stringify(out) + ";\n";
fs.writeFileSync(path.join(site, "assets", "search-index.js"), js, "utf8");
console.log("entries: " + out.length + "  bytes: " + Buffer.byteLength(js));
