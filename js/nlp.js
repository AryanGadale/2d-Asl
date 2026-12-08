const STOP_WORDS = new Set([
  "a", "an", "the", "is", "am", "are", "was", "were", "be", "been", "being",
  "to", "of", "in", "at", "on", "for", "and", "or", "do", "does", "did", "will", "would"
]);

const TIME_WORDS = new Set(["tomorrow", "yesterday", "today", "now", "later", "morning", "night", "soon"]);
const WH_WORDS = new Set(["where", "what", "who", "when", "why", "how"]);

const LEMMA_MAP = {
  "going": "go", "went": "go", "gone": "go", "goes": "go",
  "coming": "come", "came": "come", "comes": "come",
  "drinking": "drink", "drank": "drink", "drinks": "drink",
  "eating": "eat", "ate": "eat", "eats": "eat",
  "helping": "help", "helped": "help", "helps": "help",
  "needed": "need", "needs": "need", "needing": "need",
  "wanted": "want", "wants": "want", "wanting": "want",
  "waiting": "wait", "waited": "wait", "waits": "wait",
  "working": "work", "worked": "work", "works": "work",
  "studying": "study", "studied": "study",
  "living": "live", "lived": "live", "lives": "live",
  "hospitals": "hospital", "doctors": "doctor", "trains": "train", "books": "book",
  "me": "i", "my": "my", "your": "your", "i'm": "i", "im": "i"
};

const CONTRACTIONS = {
  "don't": "not", "doesn't": "not", "didn't": "not",
  "can't": "cannot", "won't": "not",
  "i'm": "i", "you're": "you", "we're": "we", "they're": "they",
  "where's": "where", "what's": "what", "who's": "who"
};

function englishToGloss(sentence, vocabSet) {
  let clean = sentence.toLowerCase().trim();
  clean = clean.replace(/thank you/g, "thank_you");
  clean = clean.replace(/[^a-z0-9'_\s]/g, " ");

  const rawTokens = clean.split(/\s+/).filter(Boolean);
  const timeTokens = [];
  const whTokens = [];
  const mainTokens = [];

  for (let tok of rawTokens) {
    if (CONTRACTIONS[tok]) tok = CONTRACTIONS[tok];
    tok = tok.replace(/'/g, "");
    if (STOP_WORDS.has(tok)) continue;

    // Lemmatize
    let root = LEMMA_MAP[tok] || tok;
    if (!vocabSet.has(root) && root.endsWith("s") && vocabSet.has(root.slice(0, -1))) {
      root = root.slice(0, -1);
    } else if (!vocabSet.has(root) && root.endsWith("ing") && vocabSet.has(root.slice(0, -3))) {
      root = root.slice(0, -3);
    } else if (!vocabSet.has(root) && root.endsWith("ed") && vocabSet.has(root.slice(0, -2))) {
      root = root.slice(0, -2);
    }

    if (TIME_WORDS.has(root)) timeTokens.push(root);
    else if (WH_WORDS.has(root)) whTokens.push(root);
    else mainTokens.push(root);
  }

  // ASL Grammar Order: TIME -> SUBJECT/OBJECT/VERB -> WH-QUESTION
  const ordered = [...timeTokens, ...mainTokens, ...whTokens];

  return ordered.map((w) => {
    if (vocabSet.has(w)) {
      return { type: "db", word: w, label: w.replace(/_/g, " ").toUpperCase() };
    }
    return { type: "spell", word: w, label: w.toUpperCase(), letters: w.replace(/[^a-z]/g, "").split("") };
  });
}