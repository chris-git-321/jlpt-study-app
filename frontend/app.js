// ---------- elements ----------
const signedOutView = document.getElementById("signedOutView");
const appView = document.getElementById("appView");
const signInBtn = document.getElementById("signInBtn");
const signOutBtn = document.getElementById("signOutBtn");

const statsRow = document.getElementById("statsRow");
const dueCountEl = document.getElementById("dueCount");
const emptyState = document.getElementById("emptyState");
const cardWrap = document.getElementById("cardWrap");
const flashcard = document.getElementById("flashcard");
const cardLevel = document.getElementById("cardLevel");
const cardTerm = document.getElementById("cardTerm");
const cardReading = document.getElementById("cardReading");
const cardMeaning = document.getElementById("cardMeaning");
const answerRow = document.getElementById("answerRow");
const wrongBtn = document.getElementById("wrongBtn");
const rightBtn = document.getElementById("rightBtn");

const addCardBtn = document.getElementById("addCardBtn");
const backToReviewBtn = document.getElementById("backToReviewBtn");
const addCardView = document.getElementById("addCardView");
const addCardForm = document.getElementById("addCardForm");
const addCardStatus = document.getElementById("addCardStatus");
const termInput = document.getElementById("termInput");
const readingInput = document.getElementById("readingInput");
const meaningInput = document.getElementById("meaningInput");
const levelSelect = document.getElementById("levelSelect");
const typeSelect = document.getElementById("typeSelect");

// ---------- state ----------
let queue = [];
let queueIndex = 0;

// ---------- auth ----------

function getStoredToken() {
  return localStorage.getItem("idToken");
}

function handleAuthRedirect() {
  // Cognito Hosted UI (implicit grant) returns tokens in the URL hash,
  // e.g. #id_token=...&access_token=...
  if (window.location.hash.includes("id_token")) {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const idToken = params.get("id_token");
    if (idToken) {
      localStorage.setItem("idToken", idToken);
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }
}

function signIn() {
  const url =
    `${CONFIG.cognitoDomain}/login` +
    `?client_id=${CONFIG.clientId}` +
    `&response_type=token` +
    `&scope=openid+email+profile` +
    `&redirect_uri=${encodeURIComponent(CONFIG.redirectUri)}`;
  window.location.href = url;
}

function signOut() {
  localStorage.removeItem("idToken");
  const url =
    `${CONFIG.cognitoDomain}/logout` +
    `?client_id=${CONFIG.clientId}` +
    `&logout_uri=${encodeURIComponent(CONFIG.redirectUri)}`;
  window.location.href = url;
}

// ---------- API ----------

async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const res = await fetch(`${CONFIG.apiUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    throw new Error(`Request to ${path} failed: ${res.status}`);
  }
  return res.json();
}

async function fetchDueCards() {
  return apiRequest("/cards/due");
}

async function fetchStats() {
  return apiRequest("/stats");
}

async function submitAnswer(cardId, currentBox, correct) {
  return apiRequest("/cards/answer", {
    method: "POST",
    body: JSON.stringify({ cardId, currentBox, correct }),
  });
}

async function addCardRequest(card) {
  return apiRequest("/cards", {
    method: "POST",
    body: JSON.stringify(card),
  });
}

// ---------- rendering ----------

function renderStats(stats) {
  statsRow.innerHTML = "";
  for (let box = 1; box <= 5; box++) {
    const dot = document.createElement("span");
    dot.className = "box-dot" + (stats.byBox?.[box] ? " has-cards" : "");
    dot.title = `Box ${box}: ${stats.byBox?.[box] || 0} cards`;
    statsRow.appendChild(dot);
  }
  dueCountEl.textContent = `${queue.length} card${queue.length === 1 ? "" : "s"} due today`;
}

function renderCurrentCard() {
  const card = queue[queueIndex];

  flashcard.classList.remove("flipped");
  answerRow.hidden = true;

  if (!card) {
    cardWrap.hidden = true;
    emptyState.hidden = false;
    return;
  }

  cardWrap.hidden = false;
  emptyState.hidden = true;

  cardLevel.textContent = card.level || "N3";
  cardTerm.textContent = card.term;
  cardReading.textContent = card.reading || "";
  cardMeaning.textContent = card.meaning;
}

// ---------- interactions ----------

flashcard.addEventListener("click", () => {
  flashcard.classList.toggle("flipped");
  if (flashcard.classList.contains("flipped")) {
    answerRow.hidden = false;
  }
});

async function handleAnswer(correct) {
  const card = queue[queueIndex];
  if (!card) return;

  try {
    await submitAnswer(card.cardId, card.box || 1, correct);
  } catch (err) {
    console.error("Could not save that answer:", err);
  }

  queueIndex += 1;
  renderCurrentCard();
}

wrongBtn.addEventListener("click", () => handleAnswer(false));
rightBtn.addEventListener("click", () => handleAnswer(true));

signInBtn.addEventListener("click", signIn);
signOutBtn.addEventListener("click", signOut);

addCardBtn.addEventListener("click", () => {
  appView.hidden = true;
  addCardView.hidden = false;
});

backToReviewBtn.addEventListener("click", () => {
  addCardView.hidden = true;
  appView.hidden = false;
});

addCardForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  addCardStatus.hidden = true;

  const card = {
    term: termInput.value.trim(),
    reading: readingInput.value.trim(),
    meaning: meaningInput.value.trim(),
    level: levelSelect.value,
    type: typeSelect.value,
  };

  if (!card.term || !card.meaning) {
    addCardStatus.textContent = "Term and meaning are required.";
    addCardStatus.hidden = false;
    return;
  }

  try {
    await addCardRequest(card);
    addCardForm.reset();
    levelSelect.value = "N3";
    typeSelect.value = "vocab";

    addCardView.hidden = true;
    appView.hidden = false;

    // Refresh the queue and stats so the new card shows up right away.
    const [cards, stats] = await Promise.all([fetchDueCards(), fetchStats()]);
    queue = cards;
    queueIndex = 0;
    renderStats(stats);
    renderCurrentCard();
  } catch (err) {
    console.error("Could not add that card:", err);
    addCardStatus.textContent = "Could not save that card - check the console.";
    addCardStatus.hidden = false;
  }
});

// ---------- boot ----------

async function init() {
  handleAuthRedirect();

  if (!getStoredToken()) {
    signedOutView.hidden = false;
    appView.hidden = true;
    signOutBtn.hidden = true;
    return;
  }

  signedOutView.hidden = true;
  appView.hidden = false;
  signOutBtn.hidden = false;
  addCardBtn.hidden = false;

  try {
    const [cards, stats] = await Promise.all([fetchDueCards(), fetchStats()]);
    queue = cards;
    queueIndex = 0;
    renderStats(stats);
    renderCurrentCard();
  } catch (err) {
    console.error("Could not load today's review:", err);
    dueCountEl.textContent = "Could not load your cards - check the console and your config.js values.";
  }
}

init();
