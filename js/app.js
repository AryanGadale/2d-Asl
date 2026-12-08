const canvas = document.getElementById("avatarCanvas");
const avatar = new PuppetAvatar2D(canvas);

const vocabCountEl = document.getElementById("vocabCount");
const textInput = document.getElementById("textInput");
const translateBtn = document.getElementById("translateBtn");
const micBtn = document.getElementById("micBtn");
const replayBtn = document.getElementById("replayBtn");
const stopBtn = document.getElementById("stopBtn");
const speedSlider = document.getElementById("speedSlider");
const speedVal = document.getElementById("speedVal");
const glossBadges = document.getElementById("glossBadges");
const activeBanner = document.getElementById("activeBanner");
const spellOverlay = document.getElementById("spellOverlay");
const spellLetter = document.getElementById("spellLetter");
const spellWord = document.getElementById("spellWord");

let vocabSet = new Set();
let clipCache = new Map();
let lastTokens = [];

// Load available vocabulary from SQLite API
fetch("/api/vocab")
  .then((r) => r.json())
  .then((data) => {
    vocabSet = new Set(data.words);
    vocabCountEl.textContent = `${data.count.toLocaleString()} ASL Words Loaded`;
  })
  .catch(() => {
    vocabCountEl.textContent = "Server offline";
  });

async function fetchClip(word) {
  if (clipCache.has(word)) return clipCache.get(word);
  const res = await fetch(`/api/sign/${encodeURIComponent(word)}`);
  if (!res.ok) return null;
  const clip = await res.json();
  clipCache.set(word, clip);
  return clip;
}

function renderBadges(tokens) {
  glossBadges.innerHTML = "";
  if (!tokens.length) {
    glossBadges.innerHTML = `<span class="muted">No translatable words found.</span>`;
    return;
  }
  tokens.forEach((tok, idx) => {
    const span = document.createElement("span");
    span.className = `badge ${tok.type}`;
    span.id = `badge-${idx}`;
    span.textContent = tok.label;
    glossBadges.appendChild(span);
  });
}

function setActiveBadge(idx) {
  document.querySelectorAll(".badge").forEach((el) => el.classList.remove("active"));
  const active = document.getElementById(`badge-${idx}`);
  if (active) active.classList.add("active");
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function playSequence(tokens) {
  avatar.stop();
  spellOverlay.classList.add("hidden");
  if (!tokens.length) return;

  avatar.isPlaying = true;
  lastTokens = tokens;

  for (let i = 0; i < tokens.length; i++) {
    if (!avatar.isPlaying) break;
    const tok = tokens[i];
    setActiveBadge(i);

    if (tok.type === "db") {
      spellOverlay.classList.add("hidden");
      activeBanner.textContent = `Signing: ${tok.label}`;
      const clip = await fetchClip(tok.word);
      if (clip && avatar.isPlaying) {
        await avatar.playClip(clip);
      }
    } else {
      // A-Z Fingerspelling Fallback
      activeBanner.textContent = `Fingerspelling: ${tok.label}`;
      spellOverlay.classList.remove("hidden");
      avatar.returnToIdle();
      for (let li = 0; li < tok.letters.length; li++) {
        if (!avatar.isPlaying) break;
        const ch = tok.letters[li].toUpperCase();
        spellLetter.textContent = ch;
        spellWord.innerHTML = tok.letters
          .map((c, idx) => (idx === li ? `<span class="hl">${c.toUpperCase()}</span>` : c.toUpperCase()))
          .join("");
        await sleep(550 / avatar.speed);
      }
      spellOverlay.classList.add("hidden");
    }
  }

  if (avatar.isPlaying) {
    document.querySelectorAll(".badge").forEach((el) => el.classList.remove("active"));
    activeBanner.textContent = "Translation complete";
    avatar.returnToIdle();
  }
  avatar.isPlaying = false;
}

function handleTranslate() {
  const text = textInput.value.trim();
  if (!text) return;
  const tokens = englishToGloss(text, vocabSet);
  renderBadges(tokens);
  playSequence(tokens);
}

translateBtn.addEventListener("click", handleTranslate);
replayBtn.addEventListener("click", () => playSequence(lastTokens));
stopBtn.addEventListener("click", () => {
  avatar.stop();
  spellOverlay.classList.add("hidden");
  activeBanner.textContent = "Stopped";
  avatar.returnToIdle();
});

speedSlider.addEventListener("input", () => {
  avatar.speed = parseFloat(speedSlider.value);
  speedVal.textContent = `${avatar.speed.toFixed(1)}x`;
});

document.querySelectorAll(".preset-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    textInput.value = btn.dataset.text;
    handleTranslate();
  });
});

// Live Voice Input (Web Speech API)
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRec) {
  const rec = new SpeechRec();
  rec.lang = "en-US";
  rec.interimResults = false;

  micBtn.addEventListener("click", () => {
    micBtn.classList.add("listening");
    micBtn.textContent = "Listening...";
    rec.start();
  });

  rec.onresult = (e) => {
    textInput.value = e.results[0][0].transcript;
    handleTranslate();
  };
  
  rec.onend = () => {
    micBtn.classList.remove("listening");
    micBtn.textContent = "Speak (Mic)";
  };
} else {
  micBtn.disabled = true;
  micBtn.textContent = "Mic Unsupported";
}


// Add this to the very bottom of app.js to test if images load
setTimeout(() => {
  console.log("Checking images...");
  for (let key in avatar.img) {
    console.log(key, avatar.img[key].complete, avatar.img[key].src);
  }
}, 2000);