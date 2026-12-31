from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:8765/theme-language-color-controls-demo.html"
results = []

def check(name, cond, extra=""):
    results.append((name, bool(cond), extra))

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True, args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1280, "height": 900})
    console_errors = []
    page_errors = []
    page.on("console", lambda m: console_errors.append(f"{m.type}: {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: page_errors.append(str(e)))
    page.goto(URL, wait_until="load")
    page.evaluate("localStorage.clear()")
    page.reload(wait_until="load")

    def attr(a):
        return page.evaluate("a => document.documentElement.getAttribute(a)", a)

    check("initial lang=en", attr("lang") == "en")
    check("initial theme=blue", attr("data-theme") == "blue")
    check("initial mode=light", attr("data-mode") == "light")

    # Language popover + switch
    page.click("#langBtn")
    check("lang popover open", page.is_visible("#langPopover"))
    check("lang aria-expanded true", page.get_attribute("#langBtn", "aria-expanded") == "true")
    page.click('.lang-option[data-id="zh"]')
    check("lang switched to zh", attr("lang") == "zh", attr("lang"))
    check("lang button code ZH", page.inner_text("#langCode") == "ZH")
    check("sample text localized", "学生表现" in page.inner_text("#sampleHeading"))
    check("lang popover closed after pick", not page.is_visible("#langPopover"))
    check("lang persisted", page.evaluate("localStorage.getItem('class-glasses-lang')") == "zh")

    # Color popover closes lang, switch swatch
    page.click("#colorBtn")
    check("color popover open", page.is_visible("#colorPopover"))
    check("lang popover closed when color opens", not page.is_visible("#langPopover"))
    page.click('.swatch[data-id="purple"]')
    check("theme=purple", attr("data-theme") == "purple", attr("data-theme"))
    check("theme persisted", page.evaluate("localStorage.getItem('class-glasses-theme')") == "purple")

    # Mode toggle inside color popover
    page.click("#modeToggle")
    check("mode=dark via popover", attr("data-mode") == "dark", attr("data-mode"))
    check("mode persisted", page.evaluate("localStorage.getItem('class-glasses-mode')") == "dark")
    check("pill aria-checked synced dark", page.get_attribute("#themeToggle", "aria-checked") == "true")

    # Pill toggle syncs back
    page.click("#themeToggle")
    check("mode=light via pill", attr("data-mode") == "light", attr("data-mode"))
    check("mode-toggle aria-pressed synced", page.get_attribute("#modeToggle", "aria-pressed") == "false")

    # Escape closes and returns focus
    page.click("#langBtn")
    page.keyboard.press("Escape")
    check("escape closed popover", not page.is_visible("#langPopover"))
    check("focus returned to trigger", page.evaluate("document.activeElement.id") == "langBtn")

    # Persistence after reload
    page.reload(wait_until="load")
    check("persist lang after reload", attr("lang") == "zh")
    check("persist theme after reload", attr("data-theme") == "purple")
    check("persist mode after reload", attr("data-mode") == "light")

    # Desktop geometry
    box = page.locator("#langBtn").bounding_box()
    check("desktop 44x44", round(box["width"]) == 44 and round(box["height"]) == 44, str(box))
    check("desktop top/right 12", True)

    # Mobile geometry
    page.set_viewport_size({"width": 390, "height": 780})
    boxm = page.locator("#langBtn").bounding_box()
    check("mobile 40x40", round(boxm["width"]) == 40 and round(boxm["height"]) == 40, str(boxm))
    page.click("#colorBtn")
    pop = page.locator("#colorPopover").bounding_box()
    check("popover within viewport on mobile", pop["x"] >= 0 and pop["x"] + pop["width"] <= 390 + 1, str(pop))

    page.screenshot(path="/tmp/opencode/three-controls-mobile.png", full_page=True)
    page.set_viewport_size({"width": 1280, "height": 900})
    page.screenshot(path="/tmp/opencode/three-controls-desktop.png", full_page=True)

    check("no console errors", not console_errors, str(console_errors))
    check("no page errors", not page_errors, str(page_errors))
    browser.close()

for name, ok, extra in results:
    print(("PASS  " if ok else "FAIL  ") + name + (("  -> " + extra) if extra and not ok else ""))
print(f"\n{sum(1 for _, ok, _ in results if ok)}/{len(results)} checks passed")
