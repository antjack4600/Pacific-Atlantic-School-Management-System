from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:8765/theme-language-color-controls-demo.html"
res = []

def ok(name, c, extra=""):
    res.append((name, bool(c), extra))

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True, args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1360, "height": 900})
    errs = []
    page.on("console", lambda m: errs.append(m.type + ": " + m.text) if m.type in ("error", "pageerror") else None)
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(URL, wait_until="load")
    page.evaluate("localStorage.clear()")
    page.reload(wait_until="load")

    ok("8 flag buttons", page.locator(".lang-option").count() == 8, str(page.locator(".lang-option").count()))
    ok("8 color swatches", page.locator(".swatch").count() == 8, str(page.locator(".swatch").count()))
    ok("no dropdown popovers", page.locator(".color-popover").count() == 0)

    boxes = [page.locator(".lang-option").nth(i).bounding_box() for i in range(8)]
    ys = [round(b["y"]) for b in boxes]
    ok("flags horizontal same row", max(ys) - min(ys) <= 4, str(ys))
    xs = [b["x"] for b in boxes]
    ok("flags in order left->right", xs == sorted(xs))

    cboxes = [page.locator(".swatch").nth(i).bounding_box() for i in range(8)]
    cys = [round(b["y"]) for b in cboxes]
    ok("colors horizontal same row", max(cys) - min(cys) <= 4, str(cys))

    page.locator('.lang-option[data-id="zh"]').click()
    ok("lang changed to zh", page.evaluate("document.documentElement.lang") == "zh")
    ok("sample heading localized", "学生表现" in page.inner_text("#sampleHeading"))
    ok("lang persisted", page.evaluate("localStorage.getItem('class-glasses-lang')") == "zh")

    page.locator('.swatch[data-id="green"]').click()
    ok("theme green", page.evaluate("document.documentElement.getAttribute('data-theme')") == "green")
    ok("theme persisted", page.evaluate("localStorage.getItem('class-glasses-theme')") == "green")

    page.click("#modeToggle")
    ok("mode dark", page.evaluate("document.documentElement.getAttribute('data-mode')") == "dark")
    page.click("#themeToggle")
    ok("pill toggles back to light", page.evaluate("document.documentElement.getAttribute('data-mode')") == "light")

    real = [e for e in errs if "favicon" not in e.lower() and "404" not in e]
    ok("no console/page errors", len(real) == 0, " | ".join(real)[:300])
    browser.close()

for n, c, e in res:
    print(("PASS  " if c else "FAIL  ") + n + ((" -> " + e) if (e and not c) else ""))
print(f"{sum(1 for _,c,_ in res if c)}/{len(res)} passed")
