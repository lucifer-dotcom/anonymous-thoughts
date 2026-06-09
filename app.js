// ─────────────────────────────────────────
//  Anonymous Thoughts — app.js
//  Supabase backend, GitHub Pages frontend
// ─────────────────────────────────────────

const SUPABASE_URL = CONFIG.SUPABASE_URL.replace(/\/$/, "");
const API_KEY      = CONFIG.SUPABASE_ANON_KEY;
const TABLE        = CONFIG.TABLE;
const REST         = `${SUPABASE_URL}/rest/v1/${TABLE}`;

const HEADERS = {
  "Content-Type":  "application/json",
  "apikey":        API_KEY,
  "Authorization": `Bearer ${API_KEY}`,
};

// Liked IDs stored in localStorage so likes persist across reloads
const LIKED_KEY = "at_liked";
function getLiked() {
  try { return new Set(JSON.parse(localStorage.getItem(LIKED_KEY) || "[]")); }
  catch { return new Set(); }
}
function saveLiked(set) {
  localStorage.setItem(LIKED_KEY, JSON.stringify([...set]));
}

let liked = getLiked();

// ── Helpers ────────────────────────────────

function esc(str) {
  const d = document.createElement("div");
  d.textContent = str;
  return d.innerHTML;
}

function timeAgo(dateStr) {
  const diff = Math.floor((Date.now() - new Date(dateStr)) / 1000);
  if (diff < 60)    return "just now";
  if (diff < 3600)  return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function showToast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2200);
}

function showError(msg) {
  const b = document.getElementById("errorBanner");
  b.textContent = msg;
  b.style.display = "block";
  setTimeout(() => { b.style.display = "none"; }, 5000);
}

function setCount(n) {
  const badge = document.getElementById("countBadge");
  badge.textContent = n === 1 ? "1 thought shared" : `${Number(n).toLocaleString()} thoughts shared`;
}

// ── Skeleton loader ─────────────────────────

function showSkeletons() {
  document.getElementById("feed").innerHTML = Array.from({ length: 5 }, () => `
    <div class="skeleton">
      <div class="skeleton-line"></div>
      <div class="skeleton-line medium"></div>
      <div class="skeleton-line short" style="margin-top:14px"></div>
    </div>
  `).join("");
}

// ── Render a single card ────────────────────

function cardHTML(item) {
  const isLiked = liked.has(String(item.id));
  return `
    <div class="thought-card" data-id="${item.id}">
      <p class="thought-text">${esc(item.text)}</p>
      <div class="thought-meta">
        <span class="anon-badge">anonymous</span>
        <span class="dot">·</span>
        <span class="thought-time">${timeAgo(item.created_at)}</span>
        <button
          class="like-btn ${isLiked ? "liked" : ""}"
          onclick="toggleLike('${item.id}', ${item.likes || 0})"
          aria-label="${isLiked ? "Unlike" : "Like"} this thought"
        >
          <span class="heart-icon">${isLiked ? "♥" : "♡"}</span>
          <span class="like-count">${item.likes || 0}</span>
        </button>
      </div>
    </div>
  `;
}

// ── Fetch all thoughts ──────────────────────

async function loadThoughts() {
  showSkeletons();

  if (SUPABASE_URL.includes("YOUR_PROJECT") || API_KEY.includes("YOUR_ANON_KEY")) {
    document.getElementById("configNotice").style.display = "block";
    document.getElementById("feed").innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">⚙️</span>
        Update <strong>config.js</strong> with your Supabase URL and anon key.
      </div>`;
    setCount(0);
    return;
  }

  try {
    // Supabase REST: select all, order by created_at desc, limit PAGE_SIZE
    // Prefer: return=representation gives us the total count in the header
    const res = await fetch(
      `${REST}?select=*&order=created_at.desc&limit=${CONFIG.PAGE_SIZE}`,
      {
        headers: {
          ...HEADERS,
          "Prefer": "count=exact",   // asks Supabase to return total row count
        },
      }
    );

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `HTTP ${res.status}`);
    }

    // Supabase returns total count in the Content-Range header: "0-29/142"
    const range = res.headers.get("Content-Range") || "";
    const total = parseInt(range.split("/")[1]) || 0;
    setCount(total);

    const items = await res.json();
    const feed  = document.getElementById("feed");

    if (!items.length) {
      feed.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon">💭</span>
          No thoughts yet. Drop the first one.
        </div>`;
      return;
    }

    feed.innerHTML = items.map(cardHTML).join("");

  } catch (err) {
    console.error(err);
    document.getElementById("feed").innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">⚠️</span>
        Couldn't load thoughts. Check your Supabase URL, anon key, and RLS policies.
      </div>`;
    showError("Failed to connect to Supabase. See browser console for details.");
    setCount(0);
  }
}

// ── Post a new thought ──────────────────────

async function postThought() {
  const input = document.getElementById("thoughtInput");
  const btn   = document.getElementById("postBtn");
  const text  = input.value.trim();
  if (!text) return;

  btn.disabled    = true;
  btn.textContent = "Posting…";

  try {
    // Supabase expects Prefer: return=representation to get the inserted row back
    const res = await fetch(REST, {
      method: "POST",
      headers: { ...HEADERS, "Prefer": "return=representation" },
      body: JSON.stringify({ text, likes: 0 }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `HTTP ${res.status}`);
    }

    const rows = await res.json();
    const item = Array.isArray(rows) ? rows[0] : rows;

    const feed       = document.getElementById("feed");
    const emptyState = feed.querySelector(".empty-state");
    if (emptyState) feed.innerHTML = "";
    feed.insertAdjacentHTML("afterbegin", cardHTML(item));

    input.value = "";
    updateCharCount();
    showToast("Thought posted ✓");

    // Bump the count badge by 1
    const badge = document.getElementById("countBadge");
    const cur   = parseInt((badge.textContent || "").replace(/\D/g, "")) || 0;
    setCount(cur + 1);

  } catch (err) {
    console.error(err);
    showError(`Couldn't post: ${err.message}`);
    btn.disabled = false;
  } finally {
    btn.textContent = "Post anonymously";
    btn.disabled    = document.getElementById("thoughtInput").value.trim().length === 0;
  }
}

// ── Toggle like ─────────────────────────────

async function toggleLike(id, currentLikes) {
  const card = document.querySelector(`.thought-card[data-id="${id}"]`);
  if (!card) return;

  const btn   = card.querySelector(".like-btn");
  const icon  = card.querySelector(".heart-icon");
  const count = card.querySelector(".like-count");

  const wasLiked = liked.has(String(id));
  const newLikes = wasLiked ? currentLikes - 1 : currentLikes + 1;

  // Optimistic UI
  if (wasLiked) {
    liked.delete(String(id));
    btn.classList.remove("liked");
    icon.textContent = "♡";
  } else {
    liked.add(String(id));
    btn.classList.add("liked");
    icon.textContent = "♥";
  }
  count.textContent = newLikes;
  btn.setAttribute("onclick", `toggleLike('${id}', ${newLikes})`);
  saveLiked(liked);

  try {
    // Supabase REST PATCH: filter by id using query param
    const res = await fetch(`${REST}?id=eq.${id}`, {
      method:  "PATCH",
      headers: { ...HEADERS, "Prefer": "return=minimal" },
      body:    JSON.stringify({ likes: newLikes }),
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

  } catch (err) {
    // Roll back on failure
    console.error(err);
    if (wasLiked) {
      liked.add(String(id));
      btn.classList.add("liked");
      icon.textContent = "♥";
    } else {
      liked.delete(String(id));
      btn.classList.remove("liked");
      icon.textContent = "♡";
    }
    count.textContent = currentLikes;
    btn.setAttribute("onclick", `toggleLike('${id}', ${currentLikes})`);
    saveLiked(liked);
    showError("Couldn't save like. Try again.");
  }
}

// ── Char counter & submit wiring ────────────

function updateCharCount() {
  const input = document.getElementById("thoughtInput");
  const span  = document.getElementById("charCount");
  const btn   = document.getElementById("postBtn");
  const len   = input.value.length;
  const left  = 300 - len;

  span.textContent = left;
  span.className   = "char-count" + (left < 30 ? " warn" : "") + (left < 0 ? " over" : "");
  btn.disabled     = len === 0 || len > 300;
}

document.getElementById("thoughtInput").addEventListener("input", updateCharCount);

document.getElementById("thoughtInput").addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    if (!document.getElementById("postBtn").disabled) postThought();
  }
});

document.getElementById("postBtn").addEventListener("click", postThought);

// ── Boot ────────────────────────────────────
loadThoughts();
