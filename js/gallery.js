(() => {
  // Multi-folder read API (nk-media-api.gs)
  const MEDIA_API_URL =
    "https://script.google.com/macros/s/AKfycbyxy6Naa3U_4-MLiljttuzDu45ISFh8YN5UUtoz1UxeA6__TNZwnTy0JiZk_cYysG95/exec";
  // Resumable upload API (gallery-api.gs) — uploads into the 5th folder above.
  const UPLOAD_API_URL =
    "https://script.google.com/macros/s/AKfycbxMpOL6fJh_pkPxlMWQ8FVi3p14al89-SyORprCVnACDLMZLlXHFgbBGZIjECUDoI23/exec";

  // Keep in sync with FOLDER_IDS in nk-media-api.gs.
  const FOLDER_COUNT = 5;
  const MAX_BYTES = 300 * 1024 * 1024;
  const PARALLEL_UPLOADS = 2;

  const mediaSection = document.getElementById("mediaSection");
  const contributeSection = document.getElementById("contributeSection");
  const grid = document.getElementById("grid");
  const message = document.getElementById("status");
  const more = document.getElementById("more");
  const viewer = document.getElementById("viewer");
  const stage = document.getElementById("stage");
  const tabs = [...document.querySelectorAll(".tab")];
  const previous = document.getElementById("previous");
  const next = document.getElementById("next");

  const input = document.getElementById("mediaFile");
  const queueList = document.getElementById("uploadQueue");
  const overall = document.getElementById("overallProgress");
  const uploadButton = document.getElementById("uploadButton");
  const uploadStatus = document.getElementById("uploadStatus");

  const initialOffsets = () => Array(FOLDER_COUNT).fill(0);
  let activeTab = "image";
  let kind = "image";
  let offsets = initialOffsets();
  let generation = 0;
  let busy = false;
  let failed = false;
  let items = [];
  let seen = new Set();
  let currentId = null;
  let controller = null;
  let uploadedSinceLoad = { image: false, video: false };

  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const megabytes = (bytes) => (bytes / 1000000).toFixed(1) + " MB";

  // ############################## MEDIA VIEWER #############################

  function mediaUrl(params) {
    const url = new URL(MEDIA_API_URL);
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
    return url;
  }

  async function requestMedia(params, signal) {
    const response = await fetch(mediaUrl(params), { signal });
    if (!response.ok) throw new Error("Request failed");
    const data = await response.json();
    if (!data.success) throw new Error(data.error || "Request failed");
    return data;
  }

  const playIcon =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 4 13 8-13 8z"/></svg>';
  const photoIcon =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m4 18 5-5 3 3 4-6 5 7"/></svg>';

  function skeletons() {
    grid.querySelectorAll(".skeleton").forEach((el) => el.remove());
    for (let i = 0; i < 14; i += 1) {
      const el = document.createElement("div");
      el.className = "skeleton";
      el.setAttribute("aria-hidden", "true");
      grid.append(el);
    }
  }

  function thumbnailUrl(file, size) {
    const url = new URL("https://drive.google.com/thumbnail");
    url.searchParams.set("id", file.id);
    url.searchParams.set("sz", "w" + size);
    if (file.resourceKey) url.searchParams.set("resourcekey", file.resourceKey);
    return url.href;
  }

  function setThumb(tile, file) {
    const img = document.createElement("img");
    img.alt = "";
    img.loading = grid.children.length < 16 ? "eager" : "lazy";
    img.decoding = "async";
    img.onload = () => tile.classList.remove("loading");
    img.onerror = () => {
      img.remove();
      tile.classList.remove("loading");
    };
    tile.append(img);
    img.src = file.thumbnail || thumbnailUrl(file, 400);
  }

  function addTile(file, folder, rank, version) {
    if (seen.has(file.id)) return;
    seen.add(file.id);
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "tile loading";
    tile.setAttribute(
      "aria-label",
      (kind === "image" ? "Open photo " : "Play video ") + file.name,
    );
    tile.media = { ...file, folder, rank, version };
    const icon = document.createElement("span");
    icon.className = kind === "video" ? "play" : "placeholder";
    icon.innerHTML = kind === "video" ? playIcon : photoIcon;
    tile.append(icon);
    tile.onclick = () => openMedia(file.id);
    const before = [...grid.querySelectorAll(".tile")].find(
      (t) => t.media.rank > rank,
    );
    grid.insertBefore(tile, before || grid.querySelector(".skeleton") || null);
    items.push(tile.media);
    items.sort((a, b) => a.rank - b.rank);
    setThumb(tile, file);
  }

  async function loadMedia() {
    if (busy || activeTab === "contribute") return;
    const run = generation;
    busy = true;
    failed = false;
    more.hidden = true;
    message.classList.remove("empty-video");
    message.textContent = "";
    skeletons();
    const folders = offsets.flatMap((offset, index) =>
      offset === null ? [] : [index],
    );
    await Promise.all(
      folders.map(async (folder) => {
        const start = offsets[folder];
        try {
          const data = await requestMedia(
            { mode: "list", folder, kind, offset: start },
            controller.signal,
          );
          if (run !== generation) return;
          offsets[folder] = data.nextOffset == null ? null : data.nextOffset;
          (data.files || []).forEach((file, i) =>
            addTile(
              file,
              folder,
              (start + i) * FOLDER_COUNT + folder,
              data.version || 1,
            ),
          );
        } catch (_) {
          if (run === generation) failed = true;
        }
      }),
    );
    if (run !== generation) return;
    grid.querySelectorAll(".skeleton").forEach((el) => el.remove());
    busy = false;
    const remaining = offsets.some((o) => o !== null);
    const empty = !failed && !items.length && !remaining;
    message.classList.toggle("empty-video", empty && kind === "video");
    message.textContent = failed
      ? "Some folders could not load. Please retry."
      : empty
        ? kind === "video"
          ? "Sorry :("
          : "No media found."
        : "";
    more.textContent = failed ? "Retry" : "Load more";
    more.hidden = !remaining;
    if (remaining && !failed && !items.length) {
      setTimeout(() => {
        if (run === generation) loadMedia();
      }, 100);
    }
  }

  more.onclick = loadMedia;

  let moreObserver = null;
  if ("IntersectionObserver" in window) {
    moreObserver = new IntersectionObserver(
      (entries) => {
        if (
          activeTab !== "contribute" &&
          entries.some((e) => e.isIntersecting) &&
          !more.hidden &&
          !failed
        ) {
          loadMedia();
        }
      },
      { rootMargin: "1200px" },
    );
    moreObserver.observe(more);
  }

  function selectTab(value) {
    activeTab = value;
    tabs.forEach((tab) =>
      tab.setAttribute("aria-pressed", String(tab.dataset.tab === value)),
    );
    window.scrollTo(0, 0);

    if (value === "contribute") {
      mediaSection.hidden = true;
      contributeSection.hidden = false;
      return;
    }

    contributeSection.hidden = true;
    mediaSection.hidden = false;

    if (value !== kind || uploadedSinceLoad[value] || !items.length) {
      generation += 1;
      if (controller) controller.abort();
      controller = new AbortController();
      kind = value;
      offsets = initialOffsets();
      items = [];
      seen = new Set();
      busy = false;
      failed = false;
      uploadedSinceLoad[value] = false;
      grid.replaceChildren();
      grid.setAttribute("aria-label", kind === "image" ? "Photos" : "Videos");
      loadMedia();
    }
  }

  tabs.forEach((tab) => {
    tab.onclick = () => {
      if (tab.dataset.tab !== activeTab) selectTab(tab.dataset.tab);
    };
  });

  // ############################### LIGHTBOX ################################

  function driveUrl(file, preview) {
    const url = new URL(
      "https://drive.google.com/file/d/" +
        encodeURIComponent(file.id) +
        (preview ? "/preview" : "/view"),
    );
    if (file.resourceKey) url.searchParams.set("resourcekey", file.resourceKey);
    return url.href;
  }

  let controlsTimer;
  let activePhoto = null;
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let lastTap = null;
  const pointers = new Map();

  function showControls() {
    if (!viewer.open) return;
    viewer.classList.add("controls-visible");
    clearTimeout(controlsTimer);
    controlsTimer = setTimeout(
      () => viewer.classList.remove("controls-visible"),
      2000,
    );
  }

  function resetZoom() {
    activePhoto = null;
    zoom = 1;
    panX = 0;
    panY = 0;
    lastTap = null;
    pointers.clear();
  }

  function drawZoom() {
    if (!activePhoto) return;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const nw = activePhoto.naturalWidth;
    const nh = activePhoto.naturalHeight;
    if (nw && nh) {
      const fit = Math.min(width / nw, height / nh);
      const maxX = Math.max(0, (nw * fit * zoom - width) / 2);
      const maxY = Math.max(0, (nh * fit * zoom - height) / 2);
      panX = Math.max(-maxX, Math.min(maxX, panX));
      panY = Math.max(-maxY, Math.min(maxY, panY));
    }
    activePhoto.style.transform =
      "translate(" + panX + "px," + panY + "px) scale(" + zoom + ")";
  }

  function zoomAt(value, x, y) {
    const rect = stage.getBoundingClientRect();
    const cx = x - rect.left - rect.width / 2;
    const cy = y - rect.top - rect.height / 2;
    const nextZoom = Math.max(1, Math.min(5, value));
    panX = cx - ((cx - panX) * nextZoom) / zoom;
    panY = cy - ((cy - panY) * nextZoom) / zoom;
    zoom = nextZoom;
    drawZoom();
  }

  function pair() {
    const [a, b] = [...pointers.values()];
    if (!a || !b) return null;
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      d: Math.hypot(a.x - b.x, a.y - b.y),
    };
  }

  function openMedia(id) {
    const index = items.findIndex((file) => file.id === id);
    if (index < 0) return;
    const file = items[index];
    currentId = id;
    resetZoom();
    previous.disabled = index === 0;
    next.disabled = index === items.length - 1;
    document.getElementById("open-drive").href = driveUrl(file, false);
    stage.replaceChildren();
    stage.className = kind === "image" ? "has-photo" : "has-video";
    const spinner = document.createElement("div");
    spinner.className = "spinner";
    spinner.setAttribute("aria-label", "Loading media");
    if (kind === "video") {
      const frame = document.createElement("iframe");
      frame.title = "Google Drive video player";
      frame.allow = "autoplay; fullscreen; encrypted-media";
      frame.allowFullscreen = true;
      frame.onload = () => spinner.remove();
      frame.src = driveUrl(file, true);
      stage.append(frame, spinner);
    } else {
      const image = document.createElement("img");
      activePhoto = image;
      image.alt = file.name;
      image.draggable = false;
      image.onload = () => spinner.remove();
      image.onerror = () => {
        spinner.remove();
        image.alt = "Photo unavailable. Open in Drive.";
      };
      image.src = thumbnailUrl(file, 2000);
      stage.append(image, spinner);
    }
    if (!viewer.open) viewer.showModal();
    showControls();
  }

  function move(direction) {
    showControls();
    const index = items.findIndex((file) => file.id === currentId);
    if (index >= 0 && items[index + direction]) {
      openMedia(items[index + direction].id);
    }
  }

  previous.onclick = () => move(-1);
  next.onclick = () => move(1);
  document.getElementById("close").onclick = () => viewer.close();
  viewer.addEventListener("close", () => {
    currentId = null;
    resetZoom();
    clearTimeout(controlsTimer);
    viewer.classList.remove("controls-visible");
    stage.replaceChildren();
  });
  viewer.addEventListener("keydown", (event) => {
    showControls();
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      move(-1);
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      move(1);
    }
  });
  viewer.addEventListener("pointerdown", showControls);
  viewer.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") showControls();
  });
  viewer.addEventListener("focusin", showControls);

  stage.addEventListener("pointerdown", (e) => {
    if (!activePhoto || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    pointers.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      sx: e.clientX,
      sy: e.clientY,
      moved: false,
    });
    if (pointers.size > 1) pointers.forEach((p) => { p.multi = true; });
    stage.setPointerCapture(e.pointerId);
  });

  stage.addEventListener("pointermove", (e) => {
    const point = pointers.get(e.pointerId);
    if (!point || !activePhoto) return;
    const before = pair();
    const dx = e.clientX - point.x;
    const dy = e.clientY - point.y;
    point.x = e.clientX;
    point.y = e.clientY;
    if (Math.hypot(point.x - point.sx, point.y - point.sy) > 8) {
      point.moved = true;
    }
    const after = pair();
    if (before && after && before.d > 0) {
      zoomAt((zoom * after.d) / before.d, before.x, before.y);
      panX += after.x - before.x;
      panY += after.y - before.y;
      drawZoom();
    } else if (zoom > 1) {
      panX += dx;
      panY += dy;
      drawZoom();
    }
  });

  function endPointer(e, cancelled) {
    const point = pointers.get(e.pointerId);
    if (!point) return;
    pointers.delete(e.pointerId);
    if (cancelled || point.multi || pointers.size) {
      lastTap = null;
      return;
    }
    const dx = e.clientX - point.sx;
    const dy = e.clientY - point.sy;
    if (zoom === 1 && Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      lastTap = null;
      move(dx < 0 ? 1 : -1);
      return;
    }
    if (point.moved) {
      lastTap = null;
      return;
    }
    const now = Date.now();
    if (
      lastTap &&
      now - lastTap.time < 320 &&
      Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 32
    ) {
      zoomAt(zoom > 1 ? 1 : 2.5, e.clientX, e.clientY);
      lastTap = null;
    } else {
      lastTap = { time: now, x: e.clientX, y: e.clientY };
    }
  }

  stage.addEventListener("pointerup", (e) => endPointer(e, false));
  stage.addEventListener("pointercancel", (e) => endPointer(e, true));
  stage.addEventListener(
    "wheel",
    (e) => {
      if (activePhoto && e.ctrlKey) {
        e.preventDefault();
        zoomAt(zoom * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
        showControls();
      }
    },
    { passive: false },
  );
  window.addEventListener("resize", drawZoom);

  // ########################### CONTRIBUTE / UPLOAD #########################

  const queue = [];
  let uploading = false;

  async function apiPost(data) {
    const response = await fetch(UPLOAD_API_URL, {
      method: "POST",
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const result = await response.json();
    if (!result.success) {
      const error = new Error(result.error || "Request failed");
      error.retryable = result.retryable;
      throw error;
    }
    return result;
  }

  function renderQueue() {
    queueList.replaceChildren();
    const total = queue.reduce((sum, item) => sum + item.file.size, 0);
    overall.max = total || 1;
    overall.value = queue.reduce((sum, item) => sum + item.offset, 0);
    overall.hidden = !queue.length;
    for (const item of queue) {
      const row = document.createElement("li");
      const text = document.createElement("span");
      text.textContent =
        item.file.name + " · " + megabytes(item.file.size) + " · " + item.state;
      const progress = document.createElement("progress");
      progress.max = item.file.size;
      progress.value = item.offset;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove";
      remove.disabled = uploading;
      remove.onclick = () => {
        queue.splice(queue.indexOf(item), 1);
        renderQueue();
      };
      row.append(text, remove, progress);
      queueList.append(row);
    }
    input.disabled = uploading;
    uploadButton.disabled = uploading || !queue.some((x) => x.state !== "Done");
  }

  input.addEventListener("change", () => {
    uploadStatus.textContent = "";
    for (const file of input.files) {
      if (!/^(image|video)\//.test(file.type) || !file.size || file.size > MAX_BYTES) {
        uploadStatus.textContent =
          "Skipped " + file.name + " (media files up to 300 MiB only).";
        continue;
      }
      queue.push({ file, state: "Ready", offset: 0, started: 0 });
    }
    input.value = "";
    renderQueue();
  });

  function toBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(",")[1]);
      reader.onerror = () => reject(new Error("Could not read file"));
      reader.readAsDataURL(blob);
    });
  }

  async function uploadOne(item) {
    const file = item.file;
    item.state = "Starting";
    renderQueue();
    let session = item.session;
    if (session) {
      const current = await apiPost({ action: "status", uploadId: session.uploadId });
      item.offset = current.offset;
      if (current.done) {
        item.state = "Done";
        return;
      }
    } else {
      session = await apiPost({
        action: "begin",
        name: file.name,
        mimeType: file.type,
        size: file.size,
      });
      item.session = session;
      item.offset = 0;
    }
    const initialOffset = item.offset;
    item.started = Date.now();
    while (item.offset < file.size) {
      const start = item.offset;
      const blob = file.slice(start, Math.min(start + session.chunkBytes, file.size));
      const base64 = await toBase64(blob);
      let result;
      try {
        result = await apiPost({
          action: "chunk",
          uploadId: session.uploadId,
          offset: start,
          base64,
        });
      } catch (error) {
        if (error.retryable === false) throw error;
        let lastError = error;
        for (let attempt = 0; attempt < 3; attempt += 1) {
          await delay(1000 * Math.pow(2, attempt));
          try {
            result = await apiPost({ action: "status", uploadId: session.uploadId });
            break;
          } catch (e) {
            lastError = e;
          }
        }
        if (!result) throw lastError;
        if (result.offset === start && (item.retries || 0) >= 3) throw error;
        if (result.offset === start) item.retries = (item.retries || 0) + 1;
      }
      if (result.offset < start || result.offset > file.size) {
        throw new Error("Unexpected upload offset");
      }
      if (result.offset > start) {
        item.retries = 0;
      } else {
        item.retries = (item.retries || 0) + 1;
        if (item.retries > 3) throw new Error("Upload made no progress. Try again.");
        await delay(1000 * item.retries);
      }
      item.offset = result.offset;
      const seconds = Math.max(1, (Date.now() - item.started) / 1000);
      const rate = (item.offset - initialOffset) / seconds;
      const eta = rate ? Math.ceil((file.size - item.offset) / rate) : 0;
      item.state = megabytes(rate) + "/s · ~" + eta + "s left";
      renderQueue();
      if (result.done) {
        item.state = "Done";
        item.offset = file.size;
        return;
      }
      if (item.offset === file.size) {
        throw new Error("Drive has not confirmed completion");
      }
    }
  }

  uploadButton.addEventListener("click", async () => {
    if (uploading) return;
    const jobs = queue.filter((x) => x.state !== "Done");
    if (!jobs.length) return;
    uploading = true;
    let index = 0;
    let finished = 0;
    renderQueue();
    async function worker() {
      while (index < jobs.length) {
        const item = jobs[index++];
        try {
          await uploadOne(item);
        } catch (error) {
          item.state = "Failed: " + error.message;
        }
        finished += 1;
        uploadStatus.textContent = finished + " of " + jobs.length + " finished";
        renderQueue();
      }
    }
    uploadStatus.textContent = "Uploading...";
    await Promise.all(
      Array.from({ length: Math.min(PARALLEL_UPLOADS, jobs.length) }, worker),
    );
    uploading = false;
    const succeeded = jobs.filter((x) => x.state === "Done").length;
    uploadStatus.textContent =
      succeeded + " uploaded, " + (jobs.length - succeeded) + " failed.";
    if (succeeded) {
      uploadedSinceLoad.image = true;
      uploadedSinceLoad.video = true;
    }
    renderQueue();
  });

  window.__nkCleanup = () => {
    generation += 1;
    if (controller) controller.abort();
    if (moreObserver) moreObserver.disconnect();
    clearTimeout(controlsTimer);
    window.removeEventListener("resize", drawZoom);
    if (viewer.open) viewer.close();
  };

  renderQueue();
  selectTab("image");
})();
