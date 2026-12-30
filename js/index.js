(() => {
  // Clean up any previous homepage listeners/RAF loops during JS navigation
  if (typeof window.__nkCleanup === "function") {
    try {
      window.__nkCleanup();
    } catch (_) {}
    window.__nkCleanup = null;
  }

  let loadingHidden = false;
  const loaderTimers = [];
  const rafIds = [];
  const observers = [];
  const cleanupListeners = [];

  function hideLoadingScreen(immediate) {
    if (loadingHidden) return;
    loadingHidden = true;

    const loadingEl = document.getElementById("loading");
    if (!loadingEl) return;

    if (immediate) {
      loadingEl.style.display = "none";
      return;
    }

    loadingEl.classList.add("is-hidden");
    const t = window.setTimeout(() => {
      loadingEl.style.display = "none";
    }, 320);
    loaderTimers.push(t);
  }

  // Skip loader completely when returning via instant JS tab switching
  if (window.__nkNavigated) {
    hideLoadingScreen(true);
  } else if (document.readyState === "complete") {
    loaderTimers.push(window.setTimeout(() => hideLoadingScreen(false), 350));
  } else {
    const onLoad = () => {
      loaderTimers.push(window.setTimeout(() => hideLoadingScreen(false), 350));
    };
    window.addEventListener("load", onLoad, { once: true });
    cleanupListeners.push(() => window.removeEventListener("load", onLoad));
    // Fallback so slow external resources never trap visitors on the loader.
    loaderTimers.push(window.setTimeout(() => hideLoadingScreen(false), 1800));
  }

  const carouselImages = [
    { src: "img/homepage/Image001.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image002.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image003.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image004.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image005.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image006.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image007.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image008.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image009.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image010.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image011.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image012.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image013.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image014.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image015.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image016.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image017.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image018.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image019.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image020.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image021.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image022.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image023.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image024.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image025.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image026.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image027.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image028.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image029.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image030.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image031.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image032.jpg", alt: "Nandankanana event photo" },
    { src: "img/homepage/Image033.jpg", alt: "Nandankanana event photo" },
  ];

  function shuffleImages(images) {
    const shuffled = [...images];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [shuffled[index], shuffled[randomIndex]] = [
        shuffled[randomIndex],
        shuffled[index],
      ];
    }
    return shuffled;
  }

  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  let previousRowImages;
  let destroyed = false;

  document.querySelectorAll(".carousel").forEach((carousel, rowIndex) => {
    const images = shuffleImages(carouselImages);
    if (
      previousRowImages &&
      images.every((image, index) => image.src === previousRowImages[index].src)
    ) {
      images.push(images.shift());
    }
    previousRowImages = images;

    const imageCount = images.length;
    const fragment = document.createDocumentFragment();
    let resumeTimer;
    let previousFrameTime;
    let pointerIsDown = false;
    let scrollRemainder = 0;
    let loopWidth = 0;
    let inView = true;

    function measureLoop() {
      const loopStart = carousel.children[0];
      const loopEnd = carousel.children[imageCount];
      if (loopStart && loopEnd) {
        loopWidth = loopEnd.offsetLeft - loopStart.offsetLeft;
      }
    }

    function createImage({ src, alt }, isClone, index) {
      const item = document.createElement("div");
      item.className = "img";

      const image = document.createElement("img");
      image.alt = isClone ? "" : alt;
      image.loading = !isClone && index < 4 ? "eager" : "lazy";
      image.decoding = "async";
      image.draggable = false;
      image.addEventListener(
        "load",
        () => {
          item.classList.toggle(
            "is-portrait",
            image.naturalHeight > image.naturalWidth,
          );
          measureLoop();
        },
        { once: true },
      );
      image.src = src;
      item.appendChild(image);

      if (isClone) {
        item.setAttribute("aria-hidden", "true");
      }

      fragment.appendChild(item);
    }

    images.forEach((image, idx) => createImage(image, false, idx));
    images.forEach((image, idx) => createImage(image, true, idx));
    carousel.appendChild(fragment);

    // Measure once after append (no forced reflow inside requestAnimationFrame)
    measureLoop();

    if (rowIndex === 1 && carousel.children[0]) {
      const gap = parseFloat(window.getComputedStyle(carousel).columnGap) || 0;
      carousel.scrollLeft = (carousel.children[0].offsetWidth + gap) / 2;
    }

    const onResize = () => measureLoop();
    window.addEventListener("resize", onResize, { passive: true });
    cleanupListeners.push(() => window.removeEventListener("resize", onResize));

    function pauseAndResume() {
      window.clearTimeout(resumeTimer);
      previousFrameTime = undefined;
      resumeTimer = window.setTimeout(() => {
        resumeTimer = undefined;
        previousFrameTime = undefined;
      }, 2500);
    }

    const onPointerDown = () => {
      pointerIsDown = true;
      pauseAndResume();
    };
    const onPointerUp = () => {
      if (pointerIsDown) {
        pointerIsDown = false;
        pauseAndResume();
      }
    };
    const onWheel = (event) => {
      if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
        event.preventDefault();
        carousel.scrollLeft += event.deltaY;
      }
      pauseAndResume();
    };

    carousel.addEventListener("pointerdown", onPointerDown);
    carousel.addEventListener("touchstart", pauseAndResume, { passive: true });
    carousel.addEventListener("touchend", pauseAndResume, { passive: true });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    carousel.addEventListener("wheel", onWheel, { passive: false });

    cleanupListeners.push(() => {
      window.clearTimeout(resumeTimer);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    });

    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver(
        (entries) => {
          inView = entries.some((e) => e.isIntersecting);
          if (!inView) previousFrameTime = undefined;
        },
        { rootMargin: "120px" },
      );
      io.observe(carousel);
      observers.push(io);
    }

    if (!prefersReducedMotion) {
      const animate = (time) => {
        if (destroyed) return;

        if (inView && !document.hidden && !resumeTimer) {
          if (previousFrameTime !== undefined) {
            const elapsed = Math.min(time - previousFrameTime, 50);
            scrollRemainder += (28 * elapsed) / 1000;
            const pixelsToScroll = Math.floor(scrollRemainder);
            if (pixelsToScroll > 0) {
              carousel.scrollLeft += pixelsToScroll;
              scrollRemainder -= pixelsToScroll;
              if (loopWidth > 0 && carousel.scrollLeft >= loopWidth) {
                carousel.scrollLeft -= loopWidth;
              }
            }
          }
          previousFrameTime = time;
        } else {
          previousFrameTime = undefined;
        }

        rafIds[rowIndex] = window.requestAnimationFrame(animate);
      };

      rafIds[rowIndex] = window.requestAnimationFrame(animate);
    }
  });

  window.__nkCleanup = () => {
    destroyed = true;
    loaderTimers.forEach((id) => window.clearTimeout(id));
    rafIds.forEach((id) => window.cancelAnimationFrame(id));
    observers.forEach((io) => io.disconnect());
    cleanupListeners.forEach((fn) => fn());
  };
})();
