/* ==========================================================================
   app.js — 高亮 / 复制 / 复习进度 / 目录跟随 / 页内筛选
   纯静态，无依赖。file:// 直接打开即可工作。
   ========================================================================== */

(function ()
{
    "use strict";

    /* ----------------------------------------------------------------------
       1. C 语法高亮
       ---------------------------------------------------------------------- */

    var KW = [
        "auto", "break", "case", "char", "const", "continue", "default", "do",
        "double", "else", "enum", "extern", "float", "for", "goto", "if", "int",
        "long", "register", "return", "short", "signed", "sizeof", "static",
        "struct", "switch", "typedef", "union", "unsigned", "void", "volatile",
        "while", "_Bool"
    ].join("|");

    var CONSTS = "NULL|EOF|FILE|stdin|stdout|stderr|true|false|RAND_MAX";

    var RE = new RegExp(
        "(\\/\\*[\\s\\S]*?\\*\\/|\\/\\/[^\\n]*)" +          // 1 注释
        "|(\"(?:[^\"\\\\\\n]|\\\\.)*\"|'(?:[^'\\\\\\n]|\\\\.)*')" + // 2 字符串/字符
        "|(^[ \\t]*#[a-zA-Z]+[^\\n]*)" +                    // 3 预处理
        "|\\b(" + KW + ")\\b" +                             // 4 关键字
        "|\\b(" + CONSTS + ")\\b" +                         // 5 常量
        "|\\b(0[xX][0-9a-fA-F]+|\\d+(?:\\.\\d+)?(?:[eE][-+]?\\d+)?)[uUlL]*\\b", // 6 数字
        "gm"
    );

    function esc(s)
    {
        return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }

    function highlight(code)
    {
        var out = "";
        var last = 0;
        var m;

        RE.lastIndex = 0;

        while ((m = RE.exec(code)) !== null)
        {
            if (m.index > last)
            {
                out += esc(code.slice(last, m.index));
            }

            var cls = "tok-num";

            if (m[1] !== undefined)
            {
                cls = "tok-com";
            }
            else if (m[2] !== undefined)
            {
                cls = "tok-str";
            }
            else if (m[3] !== undefined)
            {
                cls = "tok-pre";
            }
            else if (m[4] !== undefined)
            {
                cls = "tok-kw";
            }
            else if (m[5] !== undefined)
            {
                cls = "tok-type";
            }

            out += '<span class="' + cls + '">' + esc(m[0]) + "</span>";
            last = m.index + m[0].length;

            if (m[0].length === 0)
            {
                RE.lastIndex++;
            }
        }

        out += esc(code.slice(last));

        return out;
    }

    document.querySelectorAll("pre > code").forEach(function (code)
    {
        if (code.dataset.hl === "done")
        {
            return;
        }

        code.innerHTML = highlight(code.textContent);
        code.dataset.hl = "done";
    });

    /* ----------------------------------------------------------------------
       2. 代码块：语言标签 + 复制按钮
       ---------------------------------------------------------------------- */

    document.querySelectorAll(".code-block").forEach(function (block)
    {
        var pre = block.querySelector("pre");
        var label = block.querySelector(".code-label");

        if (!pre || !label)
        {
            return;
        }

        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "copy-btn";
        btn.textContent = "复制";
        btn.setAttribute("aria-label", "复制这段代码");

        btn.addEventListener("click", function ()
        {
            var text = pre.innerText;

            function done(ok)
            {
                btn.textContent = ok ? "已复制" : "复制失败";
                btn.classList.toggle("done", ok);

                window.setTimeout(function ()
                {
                    btn.textContent = "复制";
                    btn.classList.remove("done");
                }, 1600);
            }

            if (navigator.clipboard && navigator.clipboard.writeText)
            {
                navigator.clipboard.writeText(text).then(function ()
                {
                    done(true);
                }, function ()
                {
                    legacyCopy(text, done);
                });
            }
            else
            {
                legacyCopy(text, done);
            }
        });

        label.appendChild(btn);
    });

    function legacyCopy(text, done)
    {
        var ta = document.createElement("textarea");

        ta.value = text;
        ta.style.position = "fixed";
        ta.style.top = "-2000px";
        document.body.appendChild(ta);
        ta.select();

        var ok = false;

        try
        {
            ok = document.execCommand("copy");
        }
        catch (e)
        {
            ok = false;
        }

        document.body.removeChild(ta);
        done(ok);
    }

    /* ----------------------------------------------------------------------
       3. 复习进度（localStorage）
       ---------------------------------------------------------------------- */

    var STORE_KEY = "ip-review-progress";
    var TOTAL_UNITS = 47;
    var boxes = Array.prototype.slice.call(
        document.querySelectorAll('input[type="checkbox"][data-track]')
    );

    function loadProgress()
    {
        try
        {
            return JSON.parse(window.localStorage.getItem(STORE_KEY) || "{}") || {};
        }
        catch (e)
        {
            return {};
        }
    }

    function saveProgress(map)
    {
        try
        {
            window.localStorage.setItem(STORE_KEY, JSON.stringify(map));
        }
        catch (e)
        {
            /* 隐私模式下忽略 */
        }
    }

    var progress = loadProgress();

    function refreshCounters()
    {
        var keys = Object.keys(progress).filter(function (k)
        {
            return progress[k] === true;
        });

        var total = Math.max(TOTAL_UNITS, keys.length);

        document.querySelectorAll("[data-progress-global]").forEach(function (el)
        {
            el.innerHTML = "<b>" + keys.length + "</b> / " + total;
        });

        document.querySelectorAll("[data-progress-page]").forEach(function (el)
        {
            var local = boxes.filter(function (b)
            {
                return b.checked;
            }).length;

            el.innerHTML = "<b>" + local + "</b> / " + boxes.length + " 已复习";
        });
    }

    boxes.forEach(function (box)
    {
        var id = box.dataset.track;

        box.checked = progress[id] === true;

        box.addEventListener("change", function ()
        {
            if (box.checked)
            {
                progress[id] = true;
            }
            else
            {
                delete progress[id];
            }

            saveProgress(progress);
            refreshCounters();
            document.body.dispatchEvent(new CustomEvent("track-change"));
        });
    });

    refreshCounters();

    /* ----------------------------------------------------------------------
       4. 侧栏目录跟随滚动
       ---------------------------------------------------------------------- */

    var sideLinks = Array.prototype.slice.call(
        document.querySelectorAll('.side a[href^="#"]')
    );

    if (sideLinks.length > 0 && "IntersectionObserver" in window)
    {
        var byId = {};

        sideLinks.forEach(function (a)
        {
            byId[a.getAttribute("href").slice(1)] = a;
        });

        var targets = Object.keys(byId)
            .map(function (id)
            {
                return document.getElementById(id);
            })
            .filter(Boolean);

        var visible = {};

        var io = new IntersectionObserver(function (entries)
        {
            entries.forEach(function (entry)
            {
                visible[entry.target.id] = entry.isIntersecting;
            });

            var current = null;

            for (var i = 0; i < targets.length; i++)
            {
                if (visible[targets[i].id])
                {
                    current = targets[i].id;
                    break;
                }
            }

            if (current === null)
            {
                return;
            }

            sideLinks.forEach(function (a)
            {
                a.classList.toggle("active", a.getAttribute("href") === "#" + current);
            });
        }, { rootMargin: "-80px 0px -70% 0px", threshold: 0 });

        targets.forEach(function (t)
        {
            io.observe(t);
        });
    }

    /* ----------------------------------------------------------------------
       5. 页内筛选
       ---------------------------------------------------------------------- */

    document.querySelectorAll("[data-filter-input]").forEach(function (input)
    {
        var itemSel = input.dataset.filterItem;
        var counter = document.querySelector(input.dataset.filterCount || "") || null;
        var buttons = Array.prototype.slice.call(
            document.querySelectorAll('[data-filter-for="' + input.id + '"]')
        );
        var activeTag = "all";

        function apply()
        {
            var q = input.value.trim().toLowerCase();
            var items = document.querySelectorAll(itemSel);
            var shown = 0;

            items.forEach(function (item)
            {
                var hay = (item.textContent || "").toLowerCase();
                var tagOk = activeTag === "all" ||
                    (item.dataset.tags || "").indexOf(activeTag) !== -1;
                var hit = tagOk && (q === "" || hay.indexOf(q) !== -1);

                item.classList.toggle("is-hidden", !hit);

                if (hit)
                {
                    shown++;
                }
            });

            if (counter)
            {
                counter.textContent = q === "" && activeTag === "all"
                    ? items.length + " 条"
                    : "命中 " + shown + " / " + items.length;
            }

            /* 简答题页：某一主题下的卡片全被筛掉时，主题标题一起隐藏，
               避免出现一连串空标题和大片空白 */
            if (itemSel === ".qa" || itemSel === ".term")
            {
                document.querySelectorAll("h2[id]").forEach(function (h)
                {
                    var node = h.nextElementSibling;
                    var anyVisible = false;

                    while (node && node.tagName !== "H2")
                    {
                        if (node.matches(itemSel) && !node.classList.contains("is-hidden"))
                        {
                            anyVisible = true;
                        }

                        if (node.querySelectorAll)
                        {
                            var inner = node.querySelectorAll(itemSel);

                            for (var k = 0; k < inner.length; k++)
                            {
                                if (!inner[k].classList.contains("is-hidden"))
                                {
                                    anyVisible = true;
                                    break;
                                }
                            }
                        }

                        node = node.nextElementSibling;
                    }

                    h.classList.toggle("is-hidden", !anyVisible);
                });
            }

            /* 侧栏目录跟着筛选走：目标被隐藏了，目录项也一起收起来 */
            document.querySelectorAll('.side a[href^="#"]').forEach(function (a)
            {
                var id = a.getAttribute("href").slice(1);
                var el = document.getElementById(id);
                if (!el)
                {
                    return;
                }

                var hidden = el.classList.contains("is-hidden");
                var n = el.parentElement;

                while (!hidden && n && n !== document.body)
                {
                    if (n.classList && n.classList.contains("is-hidden"))
                    {
                        hidden = true;
                    }
                    n = n.parentElement;
                }

                (a.closest("li") || a).classList.toggle("is-hidden", hidden);
            });
        }

        input.addEventListener("input", apply);

        buttons.forEach(function (b)
        {
            b.addEventListener("click", function ()
            {
                activeTag = b.dataset.tag || "all";

                buttons.forEach(function (x)
                {
                    x.setAttribute("aria-pressed", x === b ? "true" : "false");
                });

                apply();
            });
        });

        apply();
    });

    /* ----------------------------------------------------------------------
       6. 键盘：/ 聚焦搜索，Esc 退出
       ---------------------------------------------------------------------- */

    document.addEventListener("keydown", function (e)
    {
        var input = document.querySelector("[data-filter-input]");
        var tag = (e.target.tagName || "").toLowerCase();

        if (e.key === "/" && input && tag !== "input" && tag !== "textarea")
        {
            e.preventDefault();
            input.focus();
            input.select();
        }

        if (e.key === "Escape" && tag === "input")
        {
            e.target.value = "";
            e.target.dispatchEvent(new Event("input"));
            e.target.blur();
        }
    });

    /* ----------------------------------------------------------------------
       7. 简答题：全部展开 / 收起
       ---------------------------------------------------------------------- */

    var expandAll = document.querySelector("[data-expand-all]");

    if (expandAll)
    {
        expandAll.addEventListener("click", function ()
        {
            var list = Array.prototype.slice.call(document.querySelectorAll("details.qa"));
            var anyClosed = list.some(function (d)
            {
                return !d.open;
            });

            list.forEach(function (d)
            {
                d.open = anyClosed;
            });

            expandAll.setAttribute("aria-pressed", anyClosed ? "true" : "false");
            expandAll.textContent = anyClosed ? "全部收起" : "全部展开";
        });
    }
    /* ----------------------------------------------------------------------
       8. 全站搜索（Ctrl/Cmd + K）
       ---------------------------------------------------------------------- */

    (function ()
    {
        var INDEX = window.IP_SEARCH_INDEX || [];
        var bar = document.querySelector(".topbar-inner");
        if (!bar || INDEX.length === 0)
        {
            return;
        }

        var PAGE_LABEL = {
            "index.html": "首页",
            "knowledge.html": "知识点",
            "handwrite.html": "手写细节",
            "concepts.html": "简答题",
            "exams.html": "真题精解",
            "exam-2025.html": "2025 卷",
            "exam-2024.html": "2024 卷",
            "exam-2023.html": "2023 卷",
            "rubric.html": "评分细则",
            "glossary.html": "术语表"
        };

        var trigger = document.createElement("button");
        trigger.type = "button";
        trigger.className = "search-trigger";
        trigger.setAttribute("aria-label", "搜索全站（Ctrl+K）");
        trigger.innerHTML = '<span class="st-icon" aria-hidden="true">\u2315</span>' +
            '<span class="st-label">搜索</span><kbd>Ctrl K</kbd>';

        var brand = bar.querySelector(".brand");
        if (brand && brand.parentNode === bar)
        {
            bar.insertBefore(trigger, brand.nextSibling);
        }
        else
        {
            bar.appendChild(trigger);
        }

        var overlay = document.createElement("div");
        overlay.className = "search-overlay";
        overlay.hidden = true;
        overlay.innerHTML =
            '<div class="search-dialog" role="dialog" aria-modal="true" aria-label="全站搜索">' +
                '<div class="search-head">' +
                    '<input id="ip-global-search" type="search" placeholder="搜索全站：链表、malloc、O(n)…" ' +
                        'autocomplete="off" spellcheck="false" aria-label="搜索关键词">' +
                    '<kbd>Esc</kbd>' +
                '</div>' +
                '<div class="search-body">' +
                    '<div class="search-hint">输入关键词，支持多个词（用空格分开）。</div>' +
                    '<ul class="search-results" role="listbox" aria-label="搜索结果"></ul>' +
                '</div>' +
            '</div>';
        document.body.appendChild(overlay);

        var input = overlay.querySelector("input");
        var list = overlay.querySelector(".search-results");
        var hint = overlay.querySelector(".search-hint");
        var active = -1;

        function esc(s)
        {
            return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
                .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
        }

        function mark(text, q)
        {
            var safe = esc(text);
            if (!q)
            {
                return safe;
            }

            var lower = safe.toLowerCase();
            var target = q.toLowerCase();
            var out = "";
            var from = 0;
            var at;

            while ((at = lower.indexOf(target, from)) !== -1)
            {
                out += safe.slice(from, at) + "<mark>" + safe.slice(at, at + target.length) + "</mark>";
                from = at + target.length;
            }

            return out + safe.slice(from);
        }

        function search(q)
        {
            var terms = q.toLowerCase().split(/\s+/).filter(function (t)
            {
                return t.length > 0;
            });

            if (terms.length === 0)
            {
                return null;
            }

            var hits = [];

            INDEX.forEach(function (item)
            {
                var t = item.t.toLowerCase();
                var x = item.x.toLowerCase();
                var s = item.s.toLowerCase();
                var score = 0;

                for (var i = 0; i < terms.length; i++)
                {
                    var term = terms[i];
                    var inTitle = t.indexOf(term) !== -1;
                    var inText = x.indexOf(term) !== -1;
                    var inSec = s.indexOf(term) !== -1;

                    if (!inTitle && !inText && !inSec)
                    {
                        return;
                    }

                    if (inTitle)
                    {
                        score += 12;
                    }
                    if (t.indexOf(term) === 0)
                    {
                        score += 10;
                    }
                    if (inText)
                    {
                        score += 2;
                    }
                    if (inSec)
                    {
                        score += 3;
                    }
                }

                hits.push({ item: item, score: score });
            });

            hits.sort(function (a, b)
            {
                return b.score - a.score;
            });

            return hits.slice(0, 24);
        }

        function render(q)
        {
            active = -1;
            list.innerHTML = "";

            if (q === "")
            {
                hint.textContent = "输入关键词，支持多个词（用空格分开）。";
                return;
            }

            hint.textContent = "正在搜索…";
            var hits = search(q);

            if (!hits || hits.length === 0)
            {
                hint.textContent = "";
                list.innerHTML = '<li class="search-empty">没有找到「' + esc(q) +
                    '」。换个词试试，比如 <em>链表</em>、<em>malloc</em>、<em>O(n)</em>、<em>术语</em>。</li>';
                return;
            }

            hint.textContent = "找到 " + hits.length + " 条";

            list.innerHTML = hits.map(function (h)
            {
                var href = h.item.p + (h.item.a ? "#" + h.item.a : "");
                return '<li role="option" aria-selected="false">' +
                    '<a class="sr-item" href="' + esc(href) + '">' +
                        '<span class="sr-page">' + esc(PAGE_LABEL[h.item.p] || h.item.p) + '</span>' +
                        '<span class="sr-title">' + mark(h.item.t, q) + '</span>' +
                        '<span class="sr-ex">' + mark(h.item.x, q) + '</span>' +
                    '</a>' +
                '</li>';
            }).join("");
        }

        function setActive(i)
        {
            var items = list.querySelectorAll(".sr-item");
            if (items.length === 0)
            {
                return;
            }

            active = (i + items.length) % items.length;

            items.forEach(function (el, k)
            {
                var on = k === active;
                el.classList.toggle("active", on);
                el.parentNode.setAttribute("aria-selected", on ? "true" : "false");

                if (on)
                {
                    el.scrollIntoView({ block: "nearest" });
                }
            });
        }

        function open()
        {
            overlay.hidden = false;
            input.value = "";
            render("");
            document.body.classList.add("search-open");
            window.setTimeout(function ()
            {
                input.focus();
            }, 10);
        }

        function close()
        {
            overlay.hidden = true;
            document.body.classList.remove("search-open");
            trigger.focus();
        }

        trigger.addEventListener("click", open);
        overlay.addEventListener("mousedown", function (e)
        {
            if (e.target === overlay)
            {
                close();
            }
        });

        input.addEventListener("input", function ()
        {
            render(input.value.trim());
        });

        input.addEventListener("keydown", function (e)
        {
            if (e.key === "ArrowDown")
            {
                e.preventDefault();
                setActive(active + 1);
            }
            else if (e.key === "ArrowUp")
            {
                e.preventDefault();
                setActive(active - 1);
            }
            else if (e.key === "Enter")
            {
                var items = list.querySelectorAll(".sr-item");
                if (items.length > 0)
                {
                    e.preventDefault();
                    (items[active >= 0 ? active : 0]).click();
                }
            }
            else if (e.key === "Escape")
            {
                close();
            }
        });

        document.addEventListener("keydown", function (e)
        {
            if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K"))
            {
                e.preventDefault();

                if (overlay.hidden)
                {
                    open();
                }
                else
                {
                    close();
                }
            }
            else if (e.key === "Escape" && !overlay.hidden)
            {
                close();
            }
        });
    }());

    /* ----------------------------------------------------------------------
       9. 上一页 / 下一页
       ---------------------------------------------------------------------- */

    (function ()
    {
        var ORDER = [
            ["index.html", "首页"],
            ["knowledge.html", "知识点复习"],
            ["slides.html", "12 讲课件"],
            ["handwrite.html", "手写细节"],
            ["concepts.html", "简答题"],
            ["exams.html", "真题精解"],
            ["exam-2025.html", "2025 年卷"],
            ["exam-2024.html", "2024 年卷"],
            ["exam-2023.html", "2023 年卷"],
            ["rubric.html", "评分细则"],
            ["glossary.html", "术语表"]
        ];

        var here = (location.pathname.split("/").pop() || "index.html");
        var i = -1;

        ORDER.forEach(function (p, k)
        {
            if (p[0] === here)
            {
                i = k;
            }
        });

        if (i < 0)
        {
            return;
        }

        var host = document.querySelector(".layout > div") || document.querySelector("main");
        if (!host)
        {
            return;
        }

        var prev = i > 0 ? ORDER[i - 1] : null;
        var next = i < ORDER.length - 1 ? ORDER[i + 1] : null;

        var nav = document.createElement("nav");
        nav.className = "pager";
        nav.setAttribute("aria-label", "上下页");

        nav.innerHTML =
            (prev
                ? '<a class="prev" href="' + prev[0] + '"><span class="label">上一页</span>' +
                  '<span class="name">' + prev[1] + '</span></a>'
                : '<span></span>') +
            (next
                ? '<a class="next" href="' + next[0] + '"><span class="label">下一页</span>' +
                  '<span class="name">' + next[1] + '</span></a>'
                : '<span></span>');

        host.appendChild(nav);
    }());

    /* ----------------------------------------------------------------------
       10. 阅读进度条 + 回到顶部
       ---------------------------------------------------------------------- */

    (function ()
    {
        var line = document.createElement("div");
        line.className = "read-progress";
        document.body.appendChild(line);

        var top = document.createElement("button");
        top.type = "button";
        top.className = "to-top";
        top.setAttribute("aria-label", "回到顶部");
        top.innerHTML = "&uarr;";
        document.body.appendChild(top);

        var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        function onScroll()
        {
            var max = document.documentElement.scrollHeight - window.innerHeight;
            var p = max > 0 ? window.scrollY / max : 0;
            line.style.transform = "scaleX(" + Math.min(1, Math.max(0, p)).toFixed(4) + ")";
            top.classList.toggle("show", window.scrollY > 700);
        }

        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("resize", onScroll);
        onScroll();

        top.addEventListener("click", function ()
        {
            window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
        });
    }());

    /* ----------------------------------------------------------------------
       11. 跳到正文（键盘用户）
       ---------------------------------------------------------------------- */

    (function ()
    {
        var target = document.getElementById("main");
        if (!target)
        {
            return;
        }

        var skip = document.createElement("a");
        skip.className = "skip-link";
        skip.href = "#main";
        skip.textContent = "跳到正文";
        document.body.insertBefore(skip, document.body.firstChild);
    }());

    /* ----------------------------------------------------------------------
       12. 返回本页时恢复滚动位置
       ---------------------------------------------------------------------- */

    (function ()
    {
        if (location.hash)
        {
            return;
        }

        var key = "ip-scroll:" + location.pathname + location.search;

        try
        {
            var saved = window.sessionStorage.getItem(key);

            if (saved !== null)
            {
                window.addEventListener("load", function ()
                {
                    window.scrollTo(0, parseInt(saved, 10) || 0);
                });
            }
        }
        catch (e)
        {
            /* 隐私模式忽略 */
        }

        window.addEventListener("pagehide", function ()
        {
            try
            {
                window.sessionStorage.setItem(key, String(window.scrollY));
            }
            catch (e)
            {
                /* ignore */
            }
        });
    }());

    /* ----------------------------------------------------------------------
       13. 窄屏：把当前页 / 当前章节滚进可见范围
       ---------------------------------------------------------------------- */

    (function ()
    {
        function center(container, item)
        {
            if (!container || !item)
            {
                return;
            }

            if (container.scrollWidth <= container.clientWidth + 4)
            {
                return;
            }

            var cr = container.getBoundingClientRect();
            var ir = item.getBoundingClientRect();
            var left = container.scrollLeft + (ir.left - cr.left)
                - (container.clientWidth - ir.width) / 2;
            container.scrollLeft = Math.max(0, left);
        }

        var nav = document.querySelector(".nav");
        if (nav)
        {
            center(nav, nav.querySelector('[aria-current="page"]'));
        }

        document.querySelectorAll(".side ol, .side ul").forEach(function (list)
        {
            center(list, list.querySelector("a.active"));
        });
    }());

    /* ----------------------------------------------------------------------
       14. 简答题自测（主动回忆：先自己想，再翻面，最后自评）
       ---------------------------------------------------------------------- */

    (function ()
    {
        var items = Array.prototype.slice.call(document.querySelectorAll("details.qa"));
        var bar = document.querySelector(".filter-bar");
        if (items.length === 0 || !bar)
        {
            return;
        }

        var DATA = items.map(function (d)
        {
            var q = d.querySelector(".qa-q");
            var a = d.querySelector(".qa-a");
            var m = d.querySelector(".qa-meta");
            return {
                id: d.id,
                q: q ? q.innerHTML : "",
                a: a ? a.innerHTML : "",
                m: m ? m.textContent.trim() : ""
            };
        });

        var STORE = "ip-selftest-again";
        var state = { queue: [], pos: 0, ok: 0, again: 0, mode: "all" };

        function loadAgain()
        {
            try
            {
                return JSON.parse(window.localStorage.getItem(STORE) || "[]") || [];
            }
            catch (e)
            {
                return [];
            }
        }

        function saveAgain(list)
        {
            try
            {
                window.localStorage.setItem(STORE, JSON.stringify(list));
            }
            catch (e)
            {
                /* ignore */
            }
        }

        function setAgain(id, isAgain)
        {
            var list = loadAgain().filter(function (x)
            {
                return x !== id;
            });

            if (isAgain)
            {
                list.push(id);
            }

            saveAgain(list);
        }

        var startBtn = document.createElement("button");
        startBtn.type = "button";
        startBtn.className = "fbtn";
        startBtn.textContent = "自测模式";
        bar.appendChild(startBtn);

        var againBtn = document.createElement("button");
        againBtn.type = "button";
        againBtn.className = "fbtn";
        againBtn.hidden = true;
        bar.appendChild(againBtn);

        function refreshAgainBtn()
        {
            var n = loadAgain().filter(function (id)
            {
                return document.getElementById(id);
            }).length;

            againBtn.hidden = n === 0;
            againBtn.textContent = "重练错题 (" + n + ")";
        }

        var ov = document.createElement("div");
        ov.className = "selftest";
        ov.hidden = true;
        ov.innerHTML =
            '<div class="st-card" role="dialog" aria-modal="true" aria-label="简答题自测">' +
                '<div class="st-head">' +
                    '<span class="st-count"></span>' +
                    '<span class="st-keys">空格 看答案 · 1 没记住 · 2 记住了</span>' +
                    '<button class="st-close" type="button">退出</button>' +
                '</div>' +
                '<div class="st-progress"><i></i></div>' +
                '<div class="st-body">' +
                    '<div class="st-q"></div>' +
                    '<div class="st-meta"></div>' +
                    '<div class="st-a" hidden></div>' +
                    '<div class="st-result" hidden></div>' +
                '</div>' +
                '<div class="st-foot">' +
                    '<button class="st-btn primary st-reveal" type="button">显示答案</button>' +
                    '<button class="st-btn again" type="button">没记住</button>' +
                    '<button class="st-btn ok" type="button">记住了</button>' +
                '</div>' +
            '</div>';
        document.body.appendChild(ov);

        var elCount = ov.querySelector(".st-count");
        var elBar = ov.querySelector(".st-progress i");
        var elQ = ov.querySelector(".st-q");
        var elMeta = ov.querySelector(".st-meta");
        var elA = ov.querySelector(".st-a");
        var elResult = ov.querySelector(".st-result");
        var elBody = ov.querySelector(".st-body");
        var btnReveal = ov.querySelector(".st-reveal");
        var btnAgain = ov.querySelector(".st-btn.again");
        var btnOk = ov.querySelector(".st-btn.ok");
        var btnClose = ov.querySelector(".st-close");
        var revealed = false;

        function shuffle(a)
        {
            for (var i = a.length - 1; i > 0; i--)
            {
                var j = Math.floor(Math.random() * (i + 1));
                var t = a[i];
                a[i] = a[j];
                a[j] = t;
            }

            return a;
        }

        function resetView()
        {
            elBody.classList.remove("is-result");
            elQ.hidden = false;
            elMeta.hidden = false;
            elA.hidden = true;
            elResult.hidden = true;
            btnReveal.hidden = false;
            btnAgain.hidden = true;
            btnOk.hidden = true;
        }

        function showCard()
        {
            var cur = state.queue[state.pos];

            if (!cur)
            {
                finish();
                return;
            }

            resetView();
            revealed = false;
            elQ.innerHTML = cur.q;
            elMeta.textContent = cur.m;
            elA.innerHTML = cur.a;
            elCount.textContent = "第 " + (state.pos + 1) + " / " + state.queue.length + " 题";
            elBar.style.width = ((state.pos) / state.queue.length * 100).toFixed(1) + "%";
        }

        function reveal()
        {
            if (revealed || state.pos >= state.queue.length)
            {
                return;
            }

            revealed = true;
            elA.hidden = false;
            btnReveal.hidden = true;
            btnAgain.hidden = false;
            btnOk.hidden = false;
            elA.scrollIntoView({ block: "nearest" });
        }

        function grade(isOk)
        {
            if (!revealed || state.pos >= state.queue.length)
            {
                return;
            }

            var cur = state.queue[state.pos];
            setAgain(cur.id, !isOk);

            if (isOk)
            {
                state.ok++;
            }
            else
            {
                state.again++;
            }

            state.pos++;
            refreshAgainBtn();

            if (state.pos >= state.queue.length)
            {
                finish();
            }
            else
            {
                showCard();
                elBody.scrollTop = 0;
            }
        }

        function finish()
        {
            var total = state.queue.length;
            elQ.hidden = true;
            elMeta.hidden = true;
            elA.hidden = true;
            elResult.hidden = false;
            btnReveal.hidden = true;
            btnAgain.hidden = true;
            btnOk.hidden = true;
            elCount.textContent = "本轮结束";
            elBar.style.width = "100%";

            elResult.innerHTML =
                '<div class="st-result-title">这一轮做完了</div>' +
                '<div class="st-result-nums">' +
                    '<span><b>' + total + '</b>题</span>' +
                    '<span><b>' + state.ok + '</b>记住了</span>' +
                    '<span><b>' + state.again + '</b>没记住</span>' +
                '</div>' +
                '<p class="st-result-tip">' +
                    (state.again > 0
                        ? "没记住的已经进了错题，点下面的按钮只练这些。"
                        : "全部记住了。可以退出，或者再来一轮打乱顺序。") +
                '</p>' +
                '<div class="st-result-btns">' +
                    (state.again > 0 ? '<button type="button" class="st-btn again" data-again>只练没记住的 (' + state.again + ')</button>' : "") +
                    '<button type="button" class="st-btn primary" data-restart>再来一轮</button>' +
                '</div>';

            var againEl = elResult.querySelector("[data-again]");
            if (againEl)
            {
                againEl.addEventListener("click", function ()
                {
                    start(loadAgain());
                });
            }

            elResult.querySelector("[data-restart]").addEventListener("click", function ()
            {
                start(null);
            });
        }

        function start(ids)
        {
            var pool = DATA;

            if (ids && ids.length > 0)
            {
                pool = DATA.filter(function (d)
                {
                    return ids.indexOf(d.id) !== -1;
                });
            }

            if (pool.length === 0)
            {
                return;
            }

            state = { queue: shuffle(pool.slice()), pos: 0, ok: 0, again: 0 };
            ov.hidden = false;
            document.body.classList.add("search-open");
            showCard();
            btnReveal.focus();
            refreshAgainBtn();
        }

        function close()
        {
            ov.hidden = true;
            document.body.classList.remove("search-open");
            refreshAgainBtn();
            startBtn.focus();
        }

        startBtn.addEventListener("click", function ()
        {
            start(null);
        });

        againBtn.addEventListener("click", function ()
        {
            start(loadAgain());
        });

        btnReveal.addEventListener("click", reveal);
        btnAgain.addEventListener("click", function ()
        {
            grade(false);
        });
        btnOk.addEventListener("click", function ()
        {
            grade(true);
        });
        btnClose.addEventListener("click", close);

        ov.addEventListener("keydown", function (e)
        {
            if (e.key === " " || e.key === "Enter")
            {
                if (!revealed && e.target === btnReveal)
                {
                    e.preventDefault();
                    reveal();
                }
            }
            else if (e.key === "1")
            {
                grade(false);
            }
            else if (e.key === "2")
            {
                grade(true);
            }
            else if (e.key === "Escape")
            {
                close();
            }
        });

        document.addEventListener("keydown", function (e)
        {
            if (ov.hidden)
            {
                return;
            }

            if (e.key === "Escape")
            {
                close();
            }
            else if (e.key === " " && !revealed)
            {
                e.preventDefault();
                reveal();
            }
            else if (e.key === "1")
            {
                grade(false);
            }
            else if (e.key === "2")
            {
                grade(true);
            }
        });

        refreshAgainBtn();
    }());

    /* ----------------------------------------------------------------------
       15. 真题页：模拟考试（计时 + 藏答案）
       ---------------------------------------------------------------------- */

    (function ()
    {
        var qsec = document.querySelector(".qsec");
        var head = document.querySelector(".page-head");
        if (!qsec || !head)
        {
            return;
        }

        var tools = document.createElement("div");
        tools.className = "exam-tools";
        tools.innerHTML =
            '<button type="button" class="tbtn" data-hide>隐藏答案</button>' +
            '<button type="button" class="tbtn" data-timer>开始 120 分钟计时</button>' +
            '<button type="button" class="tbtn ghost" data-reset hidden>重置</button>' +
            '<span class="tclock" hidden>120:00</span>';
        head.insertAdjacentElement("afterend", tools);

        var btnHide = tools.querySelector("[data-hide]");
        var btnTimer = tools.querySelector("[data-timer]");
        var btnReset = tools.querySelector("[data-reset]");
        var clock = tools.querySelector(".tclock");

        /* 藏答案 */
        btnHide.addEventListener("click", function ()
        {
            var on = document.body.classList.toggle("hide-answers");
            btnHide.textContent = on ? "显示答案" : "隐藏答案";
            btnHide.setAttribute("aria-pressed", on ? "true" : "false");
        });

        /* 计时 */
        var total = 120 * 60;
        var left = total;
        var timer = null;

        function show()
        {
            var m = Math.floor(left / 60);
            var s = left % 60;
            clock.textContent = (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
        }

        function tick()
        {
            left--;

            if (left <= 0)
            {
                left = 0;
                window.clearInterval(timer);
                timer = null;
                btnTimer.textContent = "时间到";
                clock.classList.add("is-over");
            }

            show();
        }

        btnTimer.addEventListener("click", function ()
        {
            if (timer)
            {
                window.clearInterval(timer);
                timer = null;
                btnTimer.textContent = "继续计时";
                return;
            }

            if (left <= 0)
            {
                left = total;
                clock.classList.remove("is-over");
            }

            btnTimer.textContent = "暂停";
            clock.hidden = false;
            btnReset.hidden = false;
            show();
            timer = window.setInterval(tick, 1000);
        });

        btnReset.addEventListener("click", function ()
        {
            if (timer)
            {
                window.clearInterval(timer);
                timer = null;
            }

            left = total;
            show();
            clock.classList.remove("is-over");
            btnTimer.textContent = "开始 120 分钟计时";
        });
    }());

    /* ----------------------------------------------------------------------
       16. 背景人物（上半身 · 放大 · 半透明）
       ---------------------------------------------------------------------- */

    (function ()
    {
        var page = (location.pathname.split("/").pop() || "index.html");

        var BG = {
            "index.html": ["bg_bocchi_hitori", "bg_mygo_tomori"],
            "knowledge.html": ["bg_bocchi_ryo", "bg_mygo_taki"],
            "handwrite.html": ["bg_bocchi_nijika", "bg_mygo_rana"],
            "concepts.html": ["bg_bocchi_ikuyo", "bg_mygo_anon"],
            "exams.html": ["bg_mygo_soyo", "bg_bocchi_hitori"],
            "exam-2025.html": ["bg_mygo_anon", "bg_bocchi_hitori"],
            "exam-2024.html": ["bg_mygo_soyo", "bg_bocchi_nijika"],
            "exam-2023.html": ["bg_mygo_tomori", "bg_bocchi_ryo"],
            "rubric.html": ["bg_mygo_taki", "bg_bocchi_nijika"],
            "glossary.html": ["bg_mygo_rana", "bg_bocchi_ikuyo"]
        };

        var list = BG[page];
        if (!list)
        {
            return;
        }

        var layer = document.createElement("div");
        layer.className = "bg-deco";
        layer.setAttribute("aria-hidden", "true");

        list.forEach(function (name, i)
        {
            var img = document.createElement("img");
            img.src = "assets/chars/" + name + ".webp";
            img.alt = "";
            img.decoding = "async";
            img.className = i === 0 ? "bg-right" : "bg-left";
            layer.appendChild(img);
        });

        document.body.appendChild(layer);

        var foot = document.querySelector(".foot-inner");
        if (foot && !foot.querySelector(".credit"))
        {
            var credit = document.createElement("span");
            credit.className = "credit";
            credit.textContent = "背景人物来自《孤独摇滚！》《BanG Dream! It's MyGO!!!!!》官方网站，版权归原作者所有";
            foot.appendChild(credit);
        }
    }());

    /* ----------------------------------------------------------------------
       17. 深色 / 浅色切换
       ---------------------------------------------------------------------- */

    (function ()
    {
        var root = document.documentElement;

        function dark()
        {
            return root.getAttribute("data-theme") === "dark";
        }

        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "theme-toggle";

        function sync()
        {
            var d = dark();
            btn.textContent = d ? "\u2600" : "\u263E";
            btn.setAttribute("aria-label", d ? "切换到浅色模式" : "切换到深色模式");
            btn.title = d ? "浅色模式" : "深色模式";
        }

        btn.addEventListener("click", function ()
        {
            if (dark())
            {
                root.removeAttribute("data-theme");
            }
            else
            {
                root.setAttribute("data-theme", "dark");
            }

            try
            {
                window.localStorage.setItem("ip-theme", dark() ? "dark" : "light");
            }
            catch (e)
            {
                /* ignore */
            }

            sync();
        });

        sync();

        var anchor = document.querySelector(".search-trigger");
        if (anchor && anchor.parentNode)
        {
            anchor.insertAdjacentElement("afterend", btn);
        }
        else
        {
            var inner = document.querySelector(".topbar-inner");
            if (inner)
            {
                inner.appendChild(btn);
            }
        }
    }());

    /* ----------------------------------------------------------------------
       18. 课件页：图片加载进度
       ---------------------------------------------------------------------- */

    (function ()
    {
        var slides = Array.prototype.slice.call(document.querySelectorAll(".slide img"));
        if (slides.length < 20)
        {
            return;
        }

        var pill = document.createElement("div");
        pill.className = "load-pill";
        pill.setAttribute("role", "status");
        pill.innerHTML = '课件图片加载中 <b data-n>0</b> / ' + slides.length;
        document.body.appendChild(pill);

        var done = 0;
        var failed = 0;

        function refresh()
        {
            var n = pill.querySelector("[data-n]");
            if (n)
            {
                n.textContent = done;
            }

            if (done + failed >= slides.length)
            {
                if (failed > 0)
                {
                    pill.innerHTML = "有 " + failed + " 张课件图没加载出来，刷新一下试试";
                }
                else
                {
                    pill.hidden = true;
                }
            }
        }

        slides.forEach(function (img)
        {
            if (img.complete)
            {
                if (img.naturalWidth > 0)
                {
                    done++;
                }
                else
                {
                    failed++;
                }
            }
            else
            {
                img.addEventListener("load", function ()
                {
                    done++;
                    refresh();
                });

                img.addEventListener("error", function ()
                {
                    failed++;
                    refresh();
                });
            }
        });

        refresh();
    }());}());
