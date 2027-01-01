/* Instant client-side navigation across Nandankanan pages.
   Keeps the sticky header and rotating mandalas mounted so tab switches
   feel immediate without flickering or reloading the whole page.
   Works with both standard .html URLs and Cloudflare Pages pretty URLs. */
(() => {
  const NAV_PAGES = ["index.html", "nk-media.html", "UD-page.html"];
  const KNOWN_KEYS = new Set(["index", "nk-media", "gallery", "ud-page"]);
  const pageCache = new Map();
  const scriptCache = new Map();
  const loadedStyles = new Set();
  let navToken = 0;
  let scrollSpyRaf = 0;
  let scrollSpyLockUntil = 0;
  let scrollSpyActive = false;

  function pageKey(rawUrl) {
    const url = new URL(rawUrl, window.location.href);
    let seg = url.pathname.split("/").pop() || "";
    seg = seg.replace(/\.html$/i, "");
    if (!seg || seg.toLowerCase() === "index") return "index";
    return seg.toLowerCase();
  }

  function isKnownPage(url) {
    return url.origin === window.location.origin && KNOWN_KEYS.has(pageKey(url.href));
  }

  function homeAboutUrl() {
    const homeLink = document.querySelector(".site-brand");
    const base = homeLink ? homeLink.href : "index.html";
    const url = new URL(base, window.location.href);
    url.hash = "#about";
    return url.href;
  }

  function resolveLinkTarget(link) {
    const raw = (link.getAttribute("href") || "").trim();
    // Always resolve #about to the homepage's About section, even when
    // the persistent header is currently showing Gallery or Magazine.
    if (raw === "#about") return new URL(homeAboutUrl());
    return new URL(link.href, window.location.href);
  }

  function setNavHighlight(mode) {
    // mode: "home" | "about" | pageKey
    document.querySelectorAll(".site-nav a").forEach((link) => {
      const linkUrl = resolveLinkTarget(link);
      const linkKey = pageKey(linkUrl.href);
      const linkIsAbout = linkKey === "index" && linkUrl.hash === "#about";
      const linkIsHome = linkKey === "index" && !linkUrl.hash;

      let isActive = false;
      if (mode === "about") {
        isActive = linkIsAbout;
      } else if (mode === "home") {
        isActive = linkIsHome;
      } else {
        isActive = !linkIsAbout && linkKey === mode;
      }

      if (isActive) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }

  function updateActiveNav(targetUrl) {
    const url = new URL(targetUrl, window.location.href);
    const target = pageKey(url.href);
    if (target === "index") {
      setNavHighlight(url.hash === "#about" ? "about" : "home");
    } else {
      setNavHighlight(target);
    }
  }

  function checkAboutScrollSpy() {
    scrollSpyRaf = 0;
    if (Date.now() < scrollSpyLockUntil) return;
    if (pageKey(window.location.href) !== "index") return;
    const about = document.getElementById("about");
    if (!about) return;

    const header = document.querySelector(".site-header");
    const headerH = header ? header.getBoundingClientRect().height : 84;
    const rect = about.getBoundingClientRect();
    const triggerLine = headerH + window.innerHeight * 0.4;
    const atBottom =
      window.scrollY + window.innerHeight >=
      document.documentElement.scrollHeight - 40;

    setNavHighlight(rect.top <= triggerLine || atBottom ? "about" : "home");
  }

  function onScrollSpy() {
    if (scrollSpyRaf) return;
    scrollSpyRaf = window.requestAnimationFrame(checkAboutScrollSpy);
  }

  function syncScrollSpy() {
    const shouldRun =
      pageKey(window.location.href) === "index" &&
      !!document.getElementById("about");

    if (shouldRun && !scrollSpyActive) {
      window.addEventListener("scroll", onScrollSpy, { passive: true });
      window.addEventListener("resize", onScrollSpy, { passive: true });
      scrollSpyActive = true;
    } else if (!shouldRun && scrollSpyActive) {
      window.removeEventListener("scroll", onScrollSpy);
      window.removeEventListener("resize", onScrollSpy);
      if (scrollSpyRaf) {
        window.cancelAnimationFrame(scrollSpyRaf);
        scrollSpyRaf = 0;
      }
      scrollSpyActive = false;
    }
  }

  // Keep active underline in sync on initial load, hash changes, and scroll (even over file://)
  updateActiveNav(window.location.href);
  syncScrollSpy();
  if (scrollSpyActive && window.location.hash !== "#about") {
    checkAboutScrollSpy();
  }
  window.addEventListener("hashchange", () => {
    updateActiveNav(window.location.href);
  });

  // For file:// fallback, still update underline immediately when clicking Home/About
  if (
    window.location.protocol === "file:" ||
    !("fetch" in window) ||
    !("DOMParser" in window) ||
    !history.pushState
  ) {
    document.addEventListener("click", (event) => {
      const link = event.target.closest("a");
      if (!link) return;
      const url = resolveLinkTarget(link);
      if (pageKey(url.href) === "index") {
        scrollSpyLockUntil = Date.now() + 700;
        updateActiveNav(url.href);
      }
    });
    return;
  }

  function scrollToHash(hash, smooth = true) {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" });
      return;
    }
    const dest = document.querySelector(hash);
    if (!dest) return;
    const header = document.querySelector(".site-header");
    const headerH = header ? header.getBoundingClientRect().height : 84;
    const top = Math.max(
      0,
      dest.getBoundingClientRect().top + window.scrollY - headerH - 16,
    );
    window.scrollTo({ top, behavior: smooth ? "smooth" : "auto" });
  }

  function prefetchHtml(rawUrl) {
    const key = pageKey(rawUrl);
    if (pageCache.has(key)) return pageCache.get(key);
    const fetchUrl = new URL(rawUrl, window.location.href);
    fetchUrl.hash = "";
    const promise = fetch(fetchUrl.href, {
      credentials: "same-origin",
      redirect: "follow",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("HTTP " + res.status);
        const html = await res.text();
        return { html, finalUrl: res.url || fetchUrl.href };
      })
      .catch((err) => {
        pageCache.delete(key);
        throw err;
      });
    pageCache.set(key, promise);
    return promise;
  }

  function prefetchScript(srcUrl) {
    if (scriptCache.has(srcUrl)) return scriptCache.get(srcUrl);
    const promise = fetch(srcUrl, {
      credentials: "same-origin",
      redirect: "follow",
    })
      .then((res) => {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.text();
      })
      .catch((err) => {
        scriptCache.delete(srcUrl);
        throw err;
      });
    scriptCache.set(srcUrl, promise);
    return promise;
  }

  function warmStyles(doc, baseUrl) {
    const links = [...doc.querySelectorAll('link[rel="stylesheet"][data-nk-style]')];
    return Promise.all(
      links.map((link) => {
        const href = new URL(link.getAttribute("href"), baseUrl).href;
        if (loadedStyles.has(href)) return Promise.resolve();
        return new Promise((resolve) => {
          const preload = document.createElement("link");
          preload.rel = "preload";
          preload.as = "style";
          preload.href = href;
          preload.onload = () => {
            loadedStyles.add(href);
            resolve();
          };
          preload.onerror = resolve;
          document.head.appendChild(preload);
        });
      }),
    );
  }

  function warmPage(rawUrl) {
    prefetchHtml(rawUrl)
      .then(({ html, finalUrl }) => {
        const doc = new DOMParser().parseFromString(html, "text/html");
        warmStyles(doc, finalUrl);
        doc.querySelectorAll("script[data-nk-script][src]").forEach((s) => {
          const src = new URL(s.getAttribute("src"), finalUrl).href;
          prefetchScript(src);
        });
      })
      .catch(() => {});
  }

  function runScripts(scripts, baseUrl) {
    let chain = Promise.resolve();
    scripts.forEach((orig) => {
      chain = chain.then(async () => {
        const srcAttr = orig.getAttribute("src");
        if (srcAttr) {
          const absSrc = new URL(srcAttr, baseUrl).href;
          const code = await prefetchScript(absSrc);
          const el = document.createElement("script");
          el.textContent = code;
          document.getElementById("page-root").appendChild(el);
        } else {
          const el = document.createElement("script");
          el.textContent = orig.textContent;
          document.getElementById("page-root").appendChild(el);
        }
      });
    });
    return chain;
  }

  async function navigate(rawUrl, pushHistory = true) {
    const target = new URL(rawUrl, window.location.href);
    const targetKey = pageKey(target.href);
    const currentKey = pageKey(window.location.href);

    // Same logical page (e.g. clicking About or Home while already on / or /index.html)
    if (targetKey === currentKey) {
      if (targetKey === "index") {
        scrollSpyLockUntil = Date.now() + 700;
      }
      updateActiveNav(target.href);
      if (pushHistory && target.hash !== window.location.hash) {
        const nextUrl = new URL(window.location.href);
        nextUrl.hash = target.hash;
        history.pushState({ nk: true }, "", nextUrl.href);
      }
      scrollToHash(target.hash, true);
      return;
    }

    const token = ++navToken;
    const root = document.getElementById("page-root");
    if (!root) {
      window.location.href = target.href;
      return;
    }

    // Immediate visual feedback on the navbar underline
    updateActiveNav(target.href);
    root.classList.add("is-swapping");

    try {
      const { html, finalUrl } = await prefetchHtml(target.href);
      if (token !== navToken) return;

      const doc = new DOMParser().parseFromString(html, "text/html");
      const nextRoot = doc.getElementById("page-root");
      if (!nextRoot) {
        window.location.href = target.href;
        return;
      }

      // Load target stylesheets before swapping to prevent unstyled flashes
      const styleNodes = [...doc.querySelectorAll("[data-nk-style]")];
      await Promise.all(
        styleNodes.map((node) => {
          if (node.tagName === "LINK") {
            const href = new URL(node.getAttribute("href"), finalUrl).href;
            return new Promise((resolve) => {
              const copy = document.createElement("link");
              copy.rel = "stylesheet";
              copy.href = href;
              copy.setAttribute("data-nk-style-next", "1");
              copy.onload = () => {
                loadedStyles.add(href);
                resolve();
              };
              copy.onerror = resolve;
              document.head.appendChild(copy);
            });
          }
          const copy = document.createElement("style");
          copy.textContent = node.textContent;
          copy.setAttribute("data-nk-style-next", "1");
          document.head.appendChild(copy);
          return Promise.resolve();
        }),
      );
      if (token !== navToken) {
        document.querySelectorAll("[data-nk-style-next]").forEach((el) => el.remove());
        return;
      }

      // Clean up previous page listeners, timers, observers, and requests
      if (typeof window.__nkCleanup === "function") {
        try {
          window.__nkCleanup();
        } catch (_) {}
        window.__nkCleanup = null;
      }

      // Promote new page styles and remove previous page styles
      document.querySelectorAll("[data-nk-style]").forEach((el) => el.remove());
      document.querySelectorAll("[data-nk-style-next]").forEach((el) => {
        el.removeAttribute("data-nk-style-next");
        el.setAttribute("data-nk-style", "1");
      });

      // Extract scripts before inserting HTML so we can run them cleanly in order
      const scripts = [...nextRoot.querySelectorAll("script[data-nk-script]")];
      scripts.forEach((s) => s.remove());

      // Never show the cold-load splash overlay on JS tab transitions
      const splash = nextRoot.querySelector("#loading");
      if (splash) splash.remove();

      document.title = doc.title;
      root.innerHTML = nextRoot.innerHTML;
      window.__nkNavigated = true;

      if (pushHistory) {
        const pushUrl = new URL(finalUrl);
        pushUrl.hash = target.hash;
        history.pushState({ nk: true }, "", pushUrl.href);
      }

      root.classList.remove("is-swapping");
      syncScrollSpy();
      await runScripts(scripts, finalUrl);

      // Scroll after page scripts run so layout height is final.
      // Jump straight to target on cross-page hash navigation and re-confirm
      // once fonts/images settle so we land exactly on #about.
      if (target.hash) {
        scrollSpyLockUntil = Date.now() + 450;
        scrollToHash(target.hash, false);
        window.requestAnimationFrame(() => {
          scrollToHash(target.hash, false);
        });
        window.setTimeout(() => {
          if (window.location.hash === target.hash) {
            scrollToHash(target.hash, false);
          }
        }, 250);
      } else {
        window.scrollTo(0, 0);
      }
    } catch (_) {
      window.location.href = target.href;
    }
  }

  function isInterceptableLink(link, event) {
    if (!link) return false;
    if (event.defaultPrevented || event.button !== 0) return false;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
    if (link.target && link.target !== "_self") return false;
    if (link.hasAttribute("download")) return false;
    const raw = (link.getAttribute("href") || "").trim();
    if (!raw || raw.startsWith("mailto:") || raw.startsWith("tel:")) {
      return false;
    }
    if (raw === "#about") return true;
    if (raw.startsWith("#")) return false;
    const url = resolveLinkTarget(link);
    return isKnownPage(url);
  }

  document.addEventListener("click", (event) => {
    const link = event.target.closest("a");
    if (!isInterceptableLink(link, event)) return;
    event.preventDefault();
    navigate(resolveLinkTarget(link).href, true);
  });

  // Warm page on hover / touchstart so click swap is already ready in RAM
  const onIntent = (event) => {
    const link = event.target.closest("a");
    if (!link) return;
    const raw = (link.getAttribute("href") || "").trim();
    if (!raw || raw.startsWith("#")) return;
    const url = resolveLinkTarget(link);
    if (!isKnownPage(url)) return;
    warmPage(url.href);
  };
  document.addEventListener("pointerenter", onIntent, true);
  document.addEventListener("touchstart", onIntent, { passive: true, capture: true });

  window.addEventListener("popstate", () => {
    navigate(window.location.href, false);
  });

  // Mark initial page stylesheets as already loaded
  document.querySelectorAll('link[rel="stylesheet"][data-nk-style]').forEach((l) => {
    loadedStyles.add(new URL(l.href, window.location.href).href);
  });

  // Background prefetch all main nav tabs when the browser is idle
  const prefetchAll = () => {
    NAV_PAGES.forEach((p) => {
      const u = new URL(p, window.location.href).href;
      if (pageKey(u) !== pageKey(window.location.href)) {
        warmPage(u);
      }
    });
  };
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(prefetchAll, { timeout: 1500 });
  } else {
    window.setTimeout(prefetchAll, 500);
  }
})();
