// ==================== SUPABASE INIT ====================
const SUPABASE_URL = "https://vroqnudhkqnfgxojdsno.supabase.co";
const SUPABASE_KEY = "sb_publishable_Iaai-CsjiZLWczosvqPnCA_E6ABEieA";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ==================== DOM ELEMENTS ====================
const composerView = document.getElementById("composerView");
const viewerView = document.getElementById("viewerView");
const letterForm = document.getElementById("letterForm");
const themePicker = document.getElementById("themePicker");
const photoInput = document.getElementById("photoInput");
const photoPreviewWrap = document.getElementById("photoPreviewWrap");
const photoPreviewImg = document.getElementById("photoPreviewImg");
const removePhotoBtn = document.getElementById("removePhotoBtn");
const sealBtn = document.getElementById("sealBtn");
const shareBox = document.getElementById("shareBox");

let selectedTheme = "blush";
let compressedPhotoBlob = null;
let currentLetter = null;

// ==================== ROUTING (HASH-BASED FOR GITHUB PAGES) ====================
function handleRoute() {
  const hash = window.location.hash.replace("#", "").trim();

  // Check if replying (e.g., #reply?to=Alex&from=Maya&theme=sage)
  if (hash.startsWith("reply?")) {
    const params = new URLSearchParams(hash.replace("reply?", ""));
    showComposer({
      to: params.get("to") || "",
      from: params.get("from") || "",
      theme: params.get("theme") || "blush",
    });
    return;
  }

  // If hash has a letter ID, load Viewer
  if (hash.length > 0) {
    showViewer(hash);
  } else {
    showComposer();
  }
}

window.addEventListener("hashchange", handleRoute);
window.addEventListener("DOMContentLoaded", handleRoute);

// ==================== COMPOSER LOGIC ====================
function showComposer(prefill = {}) {
  viewerView.classList.add("hidden");
  composerView.classList.remove("hidden");
  letterForm.classList.remove("hidden");
  shareBox.classList.add("hidden");

  if (prefill.to) document.getElementById("recipientInput").value = prefill.to;
  if (prefill.from) document.getElementById("senderInput").value = prefill.from;
  if (prefill.theme) setTheme(prefill.theme);
}

function setTheme(themeName) {
  selectedTheme = themeName;
  document.body.setAttribute("data-theme", themeName);
  document.querySelectorAll(".theme-pill").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.theme === themeName);
  });
}

themePicker.addEventListener("click", (e) => {
  const btn = e.target.closest(".theme-pill");
  if (btn) setTheme(btn.dataset.theme);
});

// Client-Side Image Compression (keeps Supabase storage fast & free)
function compressImage(file, maxWidth = 900, quality = 0.82) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality);
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  });
}

photoInput.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  compressedPhotoBlob = await compressImage(file);
  photoPreviewImg.src = URL.createObjectURL(compressedPhotoBlob);
  photoPreviewWrap.classList.remove("hidden");
});

removePhotoBtn.addEventListener("click", () => {
  photoInput.value = "";
  compressedPhotoBlob = null;
  photoPreviewWrap.classList.add("hidden");
});

function generateShortId(length = 7) {
  const chars = "abcdefghijkmnpqrstuvwxyz23456789";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

letterForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  sealBtn.disabled = true;
  sealBtn.textContent = "Sealing with wax... ✨";

  try {
    const id = generateShortId();
    const recipient = document.getElementById("recipientInput").value.trim();
    const sender = document.getElementById("senderInput").value.trim();
    const message = document.getElementById("messageInput").value.trim();
    const fontStyle = document.getElementById("fontSelect").value;
    const caption = document.getElementById("captionInput").value.trim();
    const passcode = document.getElementById("passcodeInput").value.trim() || null;

    let photoUrl = null;

    // Upload Polaroid if attached
    if (compressedPhotoBlob) {
      const fileName = `${id}-${Date.now()}.jpg`;
      const { error: uploadError } = await db.storage
        .from("polaroids")
        .upload(fileName, compressedPhotoBlob, { contentType: "image/jpeg" });

      if (uploadError) throw uploadError;

      const { data: publicData } = db.storage
        .from("polaroids")
        .getPublicUrl(fileName);
      photoUrl = publicData.publicUrl;
    }

    // Insert letter into Supabase
    const { error: insertError } = await db.from("letters").insert([
      {
        id,
        sender_name: sender,
        recipient_name: recipient,
        message,
        theme: selectedTheme,
        font_style: fontStyle,
        photo_url: photoUrl,
        photo_caption: caption || null,
        passcode,
      },
    ]);

    if (insertError) throw insertError;

    // Build clean shareable link
    const baseUrl = window.location.href.split("#")[0];
    const shareUrl = `${baseUrl}#${id}`;

    document.getElementById("shareRecipient").textContent = recipient;
    document.getElementById("shareUrlInput").value = shareUrl;
    document.getElementById("previewLink").href = `#${id}`;

    letterForm.classList.add("hidden");
    shareBox.classList.remove("hidden");
  } catch (err) {
    alert("Could not seal letter: " + err.message);
  } finally {
    sealBtn.disabled = false;
    sealBtn.textContent = "Seal Envelope ✨";
  }
});

// Copy link & Reset composer
document.getElementById("copyBtn").addEventListener("click", () => {
  const input = document.getElementById("shareUrlInput");
  input.select();
  navigator.clipboard.writeText(input.value);
  document.getElementById("copyBtn").textContent = "Copied! ✓";
  setTimeout(() => (document.getElementById("copyBtn").textContent = "Copy"), 2000);
});

document.getElementById("writeAnotherBtn").addEventListener("click", () => {
  letterForm.reset();
  compressedPhotoBlob = null;
  photoPreviewWrap.classList.add("hidden");
  window.location.hash = "";
  showComposer();
});

// ==================== ENVELOPE VIEWER LOGIC ====================
const envelope = document.getElementById("envelope");
const polaroidCard = document.getElementById("polaroidCard");
const viewerControls = document.getElementById("viewerControls");
const hintText = document.getElementById("hintText");

async function showViewer(id) {
  composerView.classList.add("hidden");
  viewerView.classList.remove("hidden");
  document.getElementById("loadingState").classList.remove("hidden");
  document.getElementById("errorState").classList.add("hidden");
  document.getElementById("envelopeStage").classList.add("hidden");

  // Reset envelope closed state
  envelope.classList.remove("open");
  polaroidCard.classList.remove("revealed");
  viewerControls.classList.remove("visible");
  hintText.style.opacity = "1";

  const { data, error } = await db
    .from("letters")
    .select("*")
    .eq("id", id)
    .single();

  document.getElementById("loadingState").classList.add("hidden");

  if (error || !data) {
    document.getElementById("errorState").classList.remove("hidden");
    return;
  }

  currentLetter = data;
  setTheme(data.theme || "blush");

  // Populate envelope & letter
  document.getElementById("envRecipient").textContent = data.recipient_name;
  document.getElementById("letterTo").textContent = data.recipient_name;
  document.getElementById("letterFrom").textContent = data.sender_name;
  document.getElementById("letterBody").textContent = data.message;
  document.getElementById("replyName").textContent = data.sender_name;

  const letterCard = document.getElementById("letterCard");
  letterCard.classList.toggle("serif-font", data.font_style === "serif");

  const dateObj = new Date(data.created_at);
  document.getElementById("letterDate").textContent = dateObj.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  if (data.opened_at) {
    document.getElementById("readBadge").classList.remove("hidden");
  } else {
    document.getElementById("readBadge").classList.add("hidden");
  }

  // Polaroid setup
  if (data.photo_url) {
    polaroidCard.classList.remove("hidden");
    document.getElementById("polaroidImg").src = data.photo_url;
    document.getElementById("polaroidCaption").textContent = data.photo_caption || "";
  } else {
    polaroidCard.classList.add("hidden");
  }

  // Show lock icon on wax seal if passcode protected
  document.getElementById("waxSeal").textContent = data.passcode ? "🔒" : "❤";

  document.getElementById("envelopeStage").classList.remove("hidden");
}

function spawnParticles() {
  const themeParticles = {
    blush: ["❤", "🌸", "✨", "💌"],
    sage: ["🌿", "🌼", "✨", "🍃"],
    midnight: ["✨", "⭐", "🌙", "💫"],
    vintage: ["🕯️", "📜", "✨", "🍂"],
  };
  const symbols = themeParticles[selectedTheme] || themeParticles.blush;

  for (let i = 0; i < 14; i++) {
    setTimeout(() => {
      const el = document.createElement("div");
      el.className = "particle";
      el.textContent = symbols[Math.floor(Math.random() * symbols.length)];
      el.style.left = Math.random() * 94 + "vw";
      el.style.animationDuration = Math.random() * 1.8 + 2.4 + "s";
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 4300);
    }, i * 110);
  }
}

async function openEnvelope() {
  if (envelope.classList.contains("open")) return;

  envelope.classList.add("open");
  hintText.style.opacity = "0";
  viewerControls.classList.add("visible");
  spawnParticles();

  if (currentLetter && currentLetter.photo_url) {
    polaroidCard.classList.add("revealed");
  }

  // Mark as opened in Supabase if first time
  if (currentLetter && !currentLetter.opened_at) {
    const now = new Date().toISOString();
    currentLetter.opened_at = now;
    await db.from("letters").update({ opened_at: now }).eq("id", currentLetter.id);
  }
}

// Envelope click -> Check passcode if set
envelope.addEventListener("click", () => {
  if (envelope.classList.contains("open")) return;

  if (currentLetter && currentLetter.passcode) {
    document.getElementById("pinEntry").value = "";
    document.getElementById("pinError").classList.add("hidden");
    document.getElementById("pinModal").classList.remove("hidden");
    document.getElementById("pinEntry").focus();
  } else {
    openEnvelope();
  }
});

// Passcode Modal Handlers
document.getElementById("unlockPinBtn").addEventListener("click", () => {
  const entered = document.getElementById("pinEntry").value.trim();
  if (entered === currentLetter.passcode) {
    document.getElementById("pinModal").classList.add("hidden");
    openEnvelope();
  } else {
    document.getElementById("pinError").classList.remove("hidden");
  }
});

document.getElementById("pinEntry").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    document.getElementById("unlockPinBtn").click();
  }
});

document.getElementById("cancelPinBtn").addEventListener("click", () => {
  document.getElementById("pinModal").classList.add("hidden");
});

// Fold letter back
document.getElementById("foldBtn").addEventListener("click", () => {
  envelope.classList.remove("open");
  polaroidCard.classList.remove("revealed");
  viewerControls.classList.remove("visible");
  hintText.style.opacity = "1";
});

// Reply button (swaps To & From)
document.getElementById("replyBtn").addEventListener("click", () => {
  if (!currentLetter) return;
  const params = new URLSearchParams({
    to: currentLetter.sender_name,
    from: currentLetter.recipient_name,
    theme: currentLetter.theme || "blush",
  });
  window.location.hash = `reply?${params.toString()}`;
});

// Polaroid Zoom Lightbox
polaroidCard.addEventListener("click", () => {
  if (!currentLetter || !currentLetter.photo_url) return;
  document.getElementById("zoomedImg").src = currentLetter.photo_url;
  document.getElementById("zoomedCaption").textContent = currentLetter.photo_caption || "";
  document.getElementById("photoModal").classList.remove("hidden");
});

document.getElementById("closePhotoModal").addEventListener("click", () => {
  document.getElementById("photoModal").classList.add("hidden");
});
