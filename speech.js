// Read Greek aloud with the device's own text-to-speech, in Modern Greek
// pronunciation. Polytonic spelling is turned into modern monotonic spelling
// first, because Greek voices expect it (ἀρχῇ → αρχή, ἐγένετο → εγένετο).
(function () {
  "use strict";

  var PREFS_KEY = "greekFlashcards.voice";
  var supported = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  var prefs = { auto: false, rate: 0.85, voice: "" };
  try {
    var saved = JSON.parse(localStorage.getItem(PREFS_KEY));
    if (saved) Object.keys(prefs).forEach(function (k) { if (k in saved) prefs[k] = saved[k]; });
  } catch (e) { /* defaults */ }

  function savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) { /* ignore */ }
  }

  function greekVoices() {
    if (!supported) return [];
    return window.speechSynthesis.getVoices().filter(function (v) { return /^el([-_]|$)/i.test(v.lang); });
  }

  function chosenVoice() {
    var voices = greekVoices();
    return voices.filter(function (v) { return v.name === prefs.voice; })[0] || voices[0] || null;
  }

  // Polytonic → monotonic: drop breathings, iota subscripts, macrons and breves;
  // grave and circumflex become the single modern accent; keep one accent per
  // word (enclitics can add a second: ἄνθρωπός → άνθρωπος); keep diaeresis.
  function monotonic(text) {
    return text.split(/(\s+)/).map(function (word) {
      var d = word.normalize("NFD")
        .replace(/[\u0313\u0314\u0345\u0304\u0306]/g, "")   // breathings, iota subscript, macron, breve
        .replace(/[\u0300\u0342]/g, "\u0301");              // grave, circumflex -> acute
      var first = d.indexOf("\u0301");
      if (first !== -1) d = d.slice(0, first + 1) + d.slice(first + 1).replace(/\u0301/g, "");
      // One-syllable words carry no accent in modern spelling (τῷ -> τω, ἦν -> ην).
      if (syllables(d) <= 1) d = d.replace(/\u0301/g, "");
      return d.normalize("NFC");
    }).join("").replace(/[’᾿'ʼ]/g, "");
  }

  // Rough syllable count: vowel groups, with diphthongs (ου, αι, ει…) as one.
  function syllables(nfd) {
    var bare = nfd.replace(/[\u0300-\u036f]/g, "").toLowerCase();
    var groups = bare.match(/(ου|αι|ει|οι|υι|αυ|ευ|ηυ|[αεηιουω])/g);
    return groups ? groups.length : 0;
  }

  // A dictionary entry like "ἄγγελος, –ου, ὁ" or "ἀπό (ἀπ᾿, ἀφ᾿)" is read as its headword.
  function headword(lemma) {
    return lemma.split(/[,(]/)[0].replace(/–\S*/g, "").trim();
  }

  // Never lets a speech problem interrupt the lesson that asked for it.
  function speak(text) {
    if (!supported || !text) return;
    try {
      var synth = window.speechSynthesis;
      synth.cancel();
      var u = new window.SpeechSynthesisUtterance(monotonic(text));
      u.lang = "el-GR";
      var voice = chosenVoice();
      if (voice) u.voice = voice;
      u.rate = prefs.rate;
      synth.speak(u);
    } catch (e) {
      if (window.console) console.warn("Read aloud failed:", e);
    }
  }

  // A small "listen" button. textFn is called at click time.
  function button(textFn, label) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "speak-btn";
    b.setAttribute("aria-label", label || "Listen");
    b.title = label || "Listen";
    b.innerHTML = '<span aria-hidden="true">🔊</span>';
    b.hidden = !supported;
    b.addEventListener("click", function (e) {
      e.stopPropagation();  // don't also flip the card
      speak(typeof textFn === "function" ? textFn() : textFn);
    });
    return b;
  }

  // ---------- settings ----------

  function bindSettings() {
    var box = document.getElementById("voice-settings");
    if (!box) return;
    if (!supported) {
      box.querySelector(".voice-status").textContent = "This browser can't read text aloud.";
      box.querySelectorAll("input, select").forEach(function (el) { el.disabled = true; });
      return;
    }
    var auto = document.getElementById("voice-auto");
    var select = document.getElementById("voice-select");
    auto.checked = prefs.auto;
    auto.addEventListener("change", function () { prefs.auto = auto.checked; savePrefs(); });
    box.querySelectorAll('input[name="voice-rate"]').forEach(function (input) {
      input.checked = Number(input.value) === prefs.rate;
      input.addEventListener("change", function () {
        prefs.rate = Number(input.value);
        savePrefs();
        speak("Καλημέρα");
      });
    });
    select.addEventListener("change", function () {
      prefs.voice = select.value;
      savePrefs();
      box.querySelector(".voice-status").textContent = "Modern Greek voice: " + select.value;
      speak("Καλημέρα");
    });
    document.getElementById("voice-test").addEventListener("click", function () {
      speak("Ἐν ἀρχῇ ἦν ὁ λόγος");
    });
    var render = function () {
      var voices = greekVoices();
      var status = box.querySelector(".voice-status");
      select.textContent = "";
      voices.forEach(function (v) {
        var option = document.createElement("option");
        option.value = v.name;
        option.textContent = v.name + " (" + v.lang + ")";
        option.selected = v === chosenVoice();
        select.appendChild(option);
      });
      select.closest("label").hidden = voices.length < 2;
      status.textContent = voices.length ? "Modern Greek voice: " + chosenVoice().name :
        "No Greek voice found on this device yet. Add Greek in your phone's or computer's text-to-speech settings.";
    };
    render();
    window.speechSynthesis.addEventListener("voiceschanged", render);
  }

  window.GreekVoice = {
    supported: supported,
    speak: speak,
    button: button,
    headword: headword,
    monotonic: monotonic,
    get auto() { return supported && prefs.auto; }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindSettings);
  else bindSettings();
})();
