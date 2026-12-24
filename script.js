(function () {
  "use strict";

  var KM_PER_MI = 1.609344;

  var PRESETS = [
    { label: "400 m", km: 0.4 },
    { label: "800 m", km: 0.8 },
    { label: "1500 m", km: 1.5 },
    { label: "5 km", km: 5 },
    { label: "10 km", km: 10 },
    { label: "półmaraton", km: 21.0975 },
    { label: "maraton", km: 42.195 }
  ];

  var RACES = [
    { label: "1 km", km: 1 },
    { label: "1500 m", km: 1.5 },
    { label: "5 km", km: 5 },
    { label: "10 km", km: 10 },
    { label: "15 km", km: 15 },
    { label: "półmaraton", km: 21.0975 },
    { label: "30 km", km: 30 },
    { label: "maraton", km: 42.195 }
  ];

  function formatClock(totalSeconds) {
    if (!Number.isFinite(totalSeconds)) return "—";
    var negative = totalSeconds < 0;
    var s = Math.round(Math.abs(totalSeconds));
    var h = Math.floor(s / 3600);
    s %= 3600;
    var m = Math.floor(s / 60);
    var sec = s % 60;
    var pad = function (n) { return String(n).padStart(2, "0"); };
    var body = h > 0 ? h + ":" + pad(m) + ":" + pad(sec) : m + ":" + pad(sec);
    return negative ? "−" + body : body;
  }

  function formatNumber(n, digits) {
    return new Intl.NumberFormat("pl-PL", {
      minimumFractionDigits: 0,
      maximumFractionDigits: digits
    }).format(n);
  }

  function formatInputNumber(n) {
    var rounded = Math.round(n * 10000) / 10000;
    var text = rounded.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
    return text.replace(".", ",");
  }

  function paceFromPerKm(paceSecPerKm, unit) {
    return unit === "mi" ? paceSecPerKm * KM_PER_MI : paceSecPerKm;
  }

  function paceToPerKm(paceSecPerUnit, unit) {
    return unit === "mi" ? paceSecPerUnit / KM_PER_MI : paceSecPerUnit;
  }

  function distanceFromKm(km, unit) {
    return unit === "mi" ? km / KM_PER_MI : km;
  }

  function formatLen(km, unit) {
    if (unit === "mi") {
      var miles = km / KM_PER_MI;
      return formatNumber(miles, miles < 10 ? 2 : 1) + " mi";
    }
    if (km < 1) return formatNumber(Math.round(km * 1000), 0) + " m";
    return formatNumber(km, km < 10 ? 3 : 2) + " km";
  }

  function compute(opts) {
    var mode = opts.mode;
    var km = opts.km;
    var seconds = opts.seconds;
    var pace = opts.paceSecPerKm;
    if (mode === "pace") {
      if (km == null || seconds == null) return { ok: false, reason: "incomplete" };
      if (!(km > 0) || !(seconds > 0)) return { ok: false, reason: "nonpositive" };
      pace = seconds / km;
    } else if (mode === "time") {
      if (km == null || pace == null) return { ok: false, reason: "incomplete" };
      if (!(km > 0) || !(pace > 0)) return { ok: false, reason: "nonpositive" };
      seconds = pace * km;
    } else if (mode === "distance") {
      if (seconds == null || pace == null) return { ok: false, reason: "incomplete" };
      if (!(seconds > 0) || !(pace > 0)) return { ok: false, reason: "nonpositive" };
      km = seconds / pace;
    } else {
      return { ok: false, reason: "mode" };
    }
    if (km > 300 || seconds > 48 * 3600 || pace > 2 * 3600) {
      return { ok: false, reason: "huge" };
    }
    return {
      ok: true,
      km: km,
      seconds: seconds,
      paceSecPerKm: pace,
      speedKmh: 3600 / pace
    };
  }

  function buildPredictions(km, seconds, exp) {
    if (!Number.isFinite(exp) || exp < 1 || exp > 1.3) return { ok: false, error: "exp" };
    var rows = RACES.map(function (race) {
      var ratio = race.km / km;
      var tol = Math.max(0.01, race.km * 0.002);
      var yours = Math.abs(race.km - km) < tol;
      var t = yours ? seconds : seconds * Math.pow(ratio, exp);
      return {
        label: race.label,
        km: race.km,
        seconds: t,
        pace: t / race.km,
        yours: yours,
        far: !yours && (ratio > 5 || ratio < 0.2)
      };
    });
    if (!rows.some(function (row) { return row.yours; })) {
      rows.push({
        label: "twój dystans",
        km: km,
        seconds: seconds,
        pace: seconds / km,
        yours: true,
        far: false
      });
      rows.sort(function (a, b) { return a.km - b.km; });
    }
    return { ok: true, rows: rows };
  }

  function timeAt(distance, half, p1, p2) {
    if (distance <= half) return distance * p1;
    return half * p1 + (distance - half) * p2;
  }

  function buildSplits(km, pace, splitKm, fasterPerKm) {
    if (!(splitKm > 0) || !Number.isFinite(splitKm)) return { ok: false, error: "interval" };
    if (!Number.isFinite(fasterPerKm)) return { ok: false, error: "faster" };
    var half = km / 2;
    var p1 = pace + fasterPerKm / 2;
    var p2 = pace - fasterPerKm / 2;
    if (p1 <= 0 || p2 <= 0) return { ok: false, error: "pace" };
    var count = Math.ceil((km - 1e-9) / splitKm);
    if (count > 300) return { ok: false, error: "many" };
    var rows = [];
    for (var i = 1; i <= count; i += 1) {
      var to = Math.min(i * splitKm, km);
      var from = Math.min((i - 1) * splitKm, km);
      var length = to - from;
      if (length <= 1e-9) continue;
      var cumulative = timeAt(to, half, p1, p2);
      var previous = timeAt(from, half, p1, p2);
      rows.push({
        length: length,
        segment: cumulative - previous,
        cumulative: cumulative,
        pace: (cumulative - previous) / length
      });
    }
    return { ok: true, rows: rows };
  }

  function raceToleranceName(km) {
    var i;
    for (i = 0; i < RACES.length; i += 1) {
      var tol = Math.max(0.01, RACES[i].km * 0.002);
      if (Math.abs(RACES[i].km - km) < tol) return RACES[i].label;
    }
    for (i = 0; i < PRESETS.length; i += 1) {
      if (Math.abs(PRESETS[i].km - km) < 0.02) return PRESETS[i].label;
    }
    return formatLen(km, "km");
  }

  function previousSame(records, rec) {
    var best = null;
    records.forEach(function (other) {
      if (other.id === rec.id || other.created >= rec.created) return;
      var tol = Math.max(0.05, rec.km * 0.005);
      if (Math.abs(other.km - rec.km) > tol) return;
      if (!best || other.created > best.created) best = other;
    });
    return best;
  }

  function validRecord(raw) {
    if (!raw || typeof raw !== "object") return null;
    var km = Number(raw.km);
    var seconds = Number(raw.seconds);
    if (!(km > 0) || !(seconds > 0) || km > 300 || seconds > 48 * 3600) return null;
    var at = typeof raw.at === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.at) ? raw.at : todayISO();
    var id = typeof raw.id === "string" && raw.id.length > 0 && raw.id.length < 80 ? raw.id : uid();
    var name = String(raw.name || "").trim().slice(0, 60) || raceToleranceName(km);
    var created = Number.isFinite(Number(raw.created)) ? Number(raw.created) : Date.now();
    return { id: id, name: name, km: km, seconds: seconds, at: at, created: created };
  }

  function todayISO() {
    var d = new Date();
    var z = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate());
  }

  function uid() {
    var c = globalThis.crypto;
    if (c && typeof c.randomUUID === "function") return c.randomUUID();
    return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  }

  var api = {
    KM_PER_MI: KM_PER_MI,
    PRESETS: PRESETS,
    RACES: RACES,
    formatClock: formatClock,
    formatNumber: formatNumber,
    formatLen: formatLen,
    paceFromPerKm: paceFromPerKm,
    paceToPerKm: paceToPerKm,
    compute: compute,
    buildPredictions: buildPredictions,
    buildSplits: buildSplits,
    previousSame: previousSame,
    validRecord: validRecord,
    raceToleranceName: raceToleranceName
  };
  globalThis.Tempo = api;

  if (typeof document === "undefined") return;

  var RECORDS_KEY = "tempo-wyniki-v1";
  var DRAFT_KEY = "tempo-szkic-v1";

  var unit = "km";
  var applying = false;
  var last = null;
  var records = [];
  var statusTimer = 0;

  var form = document.getElementById("calc");
  var unitSelect = document.getElementById("unit");
  var distanceEl = document.getElementById("distance");
  var distanceLabel = document.getElementById("distance-label");
  var fieldDistance = document.getElementById("field-distance");
  var fieldTime = document.getElementById("field-time");
  var fieldPace = document.getElementById("field-pace");
  var hours = document.getElementById("hours");
  var minutes = document.getElementById("minutes");
  var secondsEl = document.getElementById("seconds");
  var paceLegend = document.getElementById("pace-legend");
  var paceMin = document.getElementById("pace-min");
  var paceSec = document.getElementById("pace-sec");
  var chips = document.getElementById("chips");
  var resultKicker = document.getElementById("result-kicker");
  var resultValue = document.getElementById("result-value");
  var resultUnit = document.getElementById("result-unit");
  var resultSub = document.getElementById("result-sub");
  var statusEl = document.getElementById("status");
  var expEl = document.getElementById("exp");
  var fasterEl = document.getElementById("faster");
  var fasterLabel = document.getElementById("faster-label");
  var intervalEl = document.getElementById("interval");
  var predTable = document.getElementById("pred-table");
  var predBody = document.getElementById("pred-body");
  var predNote = document.getElementById("pred-note");
  var splitTable = document.getElementById("split-table");
  var splitBody = document.getElementById("split-body");
  var splitNote = document.getElementById("split-note");
  var saveBox = document.getElementById("save-box");
  var saveName = document.getElementById("save-name");
  var recordsEl = document.getElementById("records");
  var recordsEmpty = document.getElementById("records-empty");
  var netEl = document.getElementById("net");

  function currentMode() {
    var checked = document.querySelector('input[name="mode"]:checked');
    return checked ? checked.value : "pace";
  }

  function setMode(mode) {
    var input = document.querySelector('input[name="mode"][value="' + mode + '"]');
    if (input) input.checked = true;
  }

  function perWord() {
    return unit === "mi" ? "milę" : "kilometr";
  }

  function perShort() {
    return unit === "mi" ? "/mi" : "/km";
  }

  function updateLabels() {
    distanceLabel.textContent = unit === "mi" ? "Dystans (mi)" : "Dystans (km)";
    paceLegend.textContent = "Tempo na " + perWord();
    fasterLabel.textContent = "Druga połowa szybsza o (s/" + (unit === "mi" ? "mi" : "km") + ")";
  }

  function applyModeVisibility() {
    var mode = currentMode();
    fieldDistance.hidden = mode === "distance";
    fieldTime.hidden = mode === "time";
    fieldPace.hidden = mode === "pace";
  }

  function readPlainNumber(el) {
    var text = el.value.trim().replace(/\s/g, "").replace(",", ".");
    if (text === "" || text === "+" || text === "-") return null;
    if (!/^[+-]?\d+(\.\d+)?$/.test(text)) return NaN;
    return Number(text);
  }

  function readInt(el, max) {
    var text = el.value.trim();
    if (text === "") return { value: null };
    if (!/^\d+$/.test(text)) return { error: "nan" };
    var n = Number(text);
    if (max != null && n > max) return { error: "range" };
    return { value: n };
  }

  function readClock() {
    var h = readInt(hours, 99);
    var m = readInt(minutes, 10000);
    var s = readInt(secondsEl, 59);
    if (h.error || m.error || s.error) {
      if (s.error === "range" || h.error === "range") return { error: "range" };
      return { error: "nan" };
    }
    if (h.value == null && m.value == null && s.value == null) return { empty: true };
    return { seconds: (h.value || 0) * 3600 + (m.value || 0) * 60 + (s.value || 0) };
  }

  function readPaceParts() {
    var m = readInt(paceMin, 999);
    var s = readInt(paceSec, 59);
    if (m.error || s.error) return { error: s.error === "range" ? "range" : "nan" };
    if (m.value == null && s.value == null) return { empty: true };
    return { seconds: (m.value || 0) * 60 + (s.value || 0) };
  }

  function writeTime(total) {
    var rounded = Math.max(0, Math.round(total));
    var h = Math.floor(rounded / 3600);
    var m = Math.floor((rounded % 3600) / 60);
    var s = rounded % 60;
    hours.value = h ? String(h) : "";
    minutes.value = String(m);
    secondsEl.value = String(s);
  }

  function writePace(secPerUnit) {
    var rounded = Math.max(0, Math.round(secPerUnit));
    paceMin.value = String(Math.floor(rounded / 60));
    paceSec.value = String(rounded % 60);
  }

  function writeAll(sol) {
    distanceEl.value = formatInputNumber(distanceFromKm(sol.km, unit));
    writeTime(sol.seconds);
    writePace(paceFromPerKm(sol.paceSecPerKm, unit));
  }

  function fillIntervals(keep) {
    var prev = keep ? intervalEl.value : "1";
    var suffix = unit === "mi" ? " mi" : " km";
    intervalEl.replaceChildren();
    [1, 5].forEach(function (n) {
      var opt = document.createElement("option");
      opt.value = String(n);
      opt.textContent = n + suffix;
      intervalEl.append(opt);
    });
    intervalEl.value = prev === "5" ? "5" : "1";
  }

  function renderChips() {
    chips.replaceChildren();
    PRESETS.forEach(function (preset) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.km = String(preset.km);
      btn.textContent = preset.label;
      btn.setAttribute("aria-pressed", "false");
      chips.append(btn);
    });
  }

  function markChips(km) {
    chips.querySelectorAll("button").forEach(function (btn) {
      var d = Number(btn.dataset.km);
      var on = km != null && Math.abs(d - km) < Math.max(0.01, d * 0.002);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function setStatus(message) {
    statusEl.textContent = message || "";
    clearTimeout(statusTimer);
    if (message) {
      statusTimer = setTimeout(function () { statusEl.textContent = ""; }, 4000);
    }
  }

  function showEmpty(message) {
    var names = { pace: "Tempo", time: "Czas", distance: "Dystans" };
    resultKicker.textContent = names[currentMode()];
    resultValue.textContent = "—";
    resultUnit.textContent = "";
    resultSub.textContent = message;
  }

  function otherPace(paceSecPerKm) {
    if (unit === "mi") return formatClock(paceSecPerKm) + "/km";
    return formatClock(paceFromPerKm(paceSecPerKm, "mi")) + "/mi";
  }

  function showResult(sol) {
    var mode = currentMode();
    var names = { pace: "Tempo", time: "Czas", distance: "Dystans" };
    resultKicker.textContent = names[mode];
    if (mode === "pace") {
      resultValue.textContent = formatClock(paceFromPerKm(sol.paceSecPerKm, unit));
      resultUnit.textContent = perShort();
    } else if (mode === "time") {
      resultValue.textContent = formatClock(sol.seconds);
      resultUnit.textContent = "";
    } else {
      var shown = distanceFromKm(sol.km, unit);
      resultValue.textContent = formatNumber(shown, shown >= 100 ? 1 : 2);
      resultUnit.textContent = unit === "mi" ? "mi" : "km";
    }
    var speed = unit === "mi"
      ? formatNumber(sol.speedKmh / KM_PER_MI, 1) + " mph"
      : formatNumber(sol.speedKmh, 1) + " km/h";
    var bits = [
      formatLen(sol.km, unit),
      "w " + formatClock(sol.seconds),
      "tempo " + formatClock(paceFromPerKm(sol.paceSecPerKm, unit)) + perShort(),
      speed,
      otherPace(sol.paceSecPerKm),
      formatClock(sol.paceSecPerKm * 0.4) + " na 400 m"
    ];
    if (mode === "pace") bits.splice(2, 1);
    if (mode === "time") bits.splice(1, 1);
    if (mode === "distance") bits.splice(0, 1);
    var known = raceToleranceName(sol.km);
    if (mode === "distance" && known !== formatLen(sol.km, "km")) bits.unshift(known);
    resultSub.textContent = bits.join(" · ");
  }

  function odcinki(count) {
    if (count === 1) return "1 odcinek";
    var mod10 = count % 10;
    var mod100 = count % 100;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return count + " odcinki";
    return count + " odcinków";
  }

  function summary(sol) {
    return formatLen(sol.km, unit) + " — " + formatClock(sol.seconds) + " — tempo " +
      formatClock(paceFromPerKm(sol.paceSecPerKm, unit)) + perShort();
  }

  function cell(text) {
    var td = document.createElement("td");
    td.textContent = text;
    return td;
  }

  function renderPredictions(sol) {
    predBody.replaceChildren();
    if (!sol) {
      predTable.hidden = true;
      predNote.textContent = "Prognoza pojawi się po obliczeniu pełnego wyniku.";
      return;
    }
    var exp = readPlainNumber(expEl);
    if (exp == null) exp = 1.06;
    var built = Number.isNaN(exp) ? { ok: false } : buildPredictions(sol.km, sol.seconds, exp);
    if (!built.ok) {
      predTable.hidden = true;
      predNote.textContent = "Wykładnik musi być liczbą od 1 do 1,30.";
      return;
    }
    predTable.hidden = false;
    predNote.textContent = "Wiersz „daleko” to ekstrapolacja poza pięciokrotność dystansu źródłowego. Traktuj ją ostrożnie.";
    built.rows.forEach(function (row) {
      var tr = document.createElement("tr");
      if (row.yours) tr.className = "is-you";
      else if (row.far) tr.className = "is-far";
      var note = row.yours ? "wynik" : row.far ? "daleko" : "szacunek";
      tr.append(
        cell(row.yours ? row.label + " · twój" : row.label),
        cell(formatClock(row.seconds)),
        cell(formatClock(paceFromPerKm(row.pace, unit)) + perShort()),
        cell(note)
      );
      predBody.append(tr);
    });
  }

  function renderSplits(sol) {
    splitBody.replaceChildren();
    if (!sol) {
      splitTable.hidden = true;
      splitNote.textContent = "Rozpiska użyje policzonego tempa.";
      return;
    }
    var fasterRaw = readPlainNumber(fasterEl);
    if (Number.isNaN(fasterRaw)) {
      splitTable.hidden = true;
      splitNote.textContent = "Różnicę tempa wpisz jako liczbę sekund. Ujemna oznacza wolniejszą drugą połowę.";
      return;
    }
    var fasterUnit = fasterRaw == null ? 0 : fasterRaw;
    var fasterPerKm = paceToPerKm(fasterUnit, unit);
    var splitUnit = Number(intervalEl.value) || 1;
    var splitKm = unit === "mi" ? splitUnit * KM_PER_MI : splitUnit;
    var built = buildSplits(sol.km, sol.paceSecPerKm, splitKm, fasterPerKm);
    if (!built.ok) {
      splitTable.hidden = true;
      if (built.error === "pace") {
        splitNote.textContent = "Druga połowa wyszłaby z zerem albo ujemnym tempem. Zmniejsz różnicę.";
      } else if (built.error === "many") {
        splitNote.textContent = "Za dużo odcinków. Wybierz dłuższy odcinek.";
      } else {
        splitNote.textContent = "Nie da się ułożyć rozpiski dla tych danych.";
      }
      return;
    }
    splitTable.hidden = false;
    splitNote.textContent = built.rows.length === 1
      ? "Jeden odcinek, od startu do mety."
      : odcinki(built.rows.length) + ". Ostatni może być krótszy.";
    built.rows.forEach(function (row, index) {
      var tr = document.createElement("tr");
      tr.append(
        cell(String(index + 1)),
        cell(formatLen(row.length, unit)),
        cell(formatClock(row.segment)),
        cell(formatClock(row.cumulative)),
        cell(formatClock(paceFromPerKm(row.pace, unit)) + perShort())
      );
      splitBody.append(tr);
    });
  }

  function calculate() {
    applyModeVisibility();
    updateLabels();
    var mode = currentMode();
    var needDist = mode !== "distance";
    var needTime = mode !== "time";
    var needPace = mode !== "pace";
    var distRaw = needDist ? readPlainNumber(distanceEl) : null;
    var timeRaw = needTime ? readClock() : { empty: true };
    var paceRaw = needPace ? readPaceParts() : { empty: true };
    var message = "";

    if (needDist && Number.isNaN(distRaw)) message = "Nie rozumiem dystansu. Użyj cyfr, przecinek albo kropka.";
    else if (needTime && timeRaw.error === "nan") message = "Czas wpisz cyframi.";
    else if (needTime && timeRaw.error === "range") message = "Sekundy od 0 do 59, godziny do 99. Minuty mogą być większe niż 59.";
    else if (needPace && paceRaw.error === "nan") message = "Tempo wpisz cyframi.";
    else if (needPace && paceRaw.error === "range") message = "Sekundy tempa od 0 do 59.";

    var km = null;
    var seconds = null;
    var paceSecPerKm = null;
    if (!message && typeof distRaw === "number") {
      if (distRaw <= 0) message = "Dystans musi być większy od zera.";
      else km = unit === "mi" ? distRaw * KM_PER_MI : distRaw;
    }
    if (!message && timeRaw.seconds != null) {
      if (timeRaw.seconds <= 0) message = "Czas musi być większy od zera.";
      else seconds = timeRaw.seconds;
    }
    if (!message && paceRaw.seconds != null) {
      if (paceRaw.seconds <= 0) message = "Tempo musi być większe od zera.";
      else paceSecPerKm = paceToPerKm(paceRaw.seconds, unit);
    }

    var sol = { ok: false, reason: "incomplete" };
    if (!message) {
      sol = compute({ mode: mode, km: km, seconds: seconds, paceSecPerKm: paceSecPerKm });
      if (!sol.ok && sol.reason === "nonpositive") message = "Wpisz wartości większe od zera.";
      else if (!sol.ok && sol.reason === "huge") message = "Za duży dystans, czas albo zbyt wolne tempo.";
      else if (!sol.ok) message = "Uzupełnij oba pola. Trzecia wartość pojawi się od razu.";
    }

    if (!sol.ok) {
      last = null;
      showEmpty(message || "Uzupełnij oba pola. Trzecia wartość pojawi się od razu.");
      renderPredictions(null);
      renderSplits(null);
      markChips(null);
    } else {
      last = sol;
      showResult(sol);
      renderPredictions(sol);
      renderSplits(sol);
      markChips(sol.km);
    }
    saveDraft();
  }

  function saveDraft() {
    var data = {
      unit: unit,
      mode: currentMode(),
      distance: distanceEl.value,
      hours: hours.value,
      minutes: minutes.value,
      seconds: secondsEl.value,
      paceMin: paceMin.value,
      paceSec: paceSec.value,
      exp: expEl.value,
      faster: fasterEl.value,
      interval: intervalEl.value
    };
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
    } catch (err) {
      /* szkic jest wygodny, ale nie blokuje liczenia */
    }
  }

  function loadDraft() {
    var raw;
    try {
      raw = localStorage.getItem(DRAFT_KEY);
    } catch (err) {
      return;
    }
    if (!raw) return;
    var data;
    try {
      data = JSON.parse(raw);
    } catch (err) {
      return;
    }
    if (!data || typeof data !== "object") return;
    applying = true;
    if (data.unit === "mi" || data.unit === "km") {
      unit = data.unit;
      unitSelect.value = unit;
    }
    updateLabels();
    fillIntervals(false);
    if (data.mode === "pace" || data.mode === "time" || data.mode === "distance") setMode(data.mode);
    distanceEl.value = String(data.distance || "");
    hours.value = String(data.hours || "");
    minutes.value = String(data.minutes || "");
    secondsEl.value = String(data.seconds || "");
    paceMin.value = String(data.paceMin || "");
    paceSec.value = String(data.paceSec || "");
    if (typeof data.exp === "string") expEl.value = data.exp;
    if (typeof data.faster === "string") fasterEl.value = data.faster;
    if (data.interval === "5" || data.interval === "1") intervalEl.value = data.interval;
    applying = false;
  }

  function loadRecords() {
    try {
      var raw = localStorage.getItem(RECORDS_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      records = Array.isArray(parsed) ? parsed.map(validRecord).filter(Boolean) : [];
    } catch (err) {
      records = [];
    }
    records.sort(function (a, b) { return b.created - a.created; });
  }

  function persistRecords() {
    try {
      localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
      return true;
    } catch (err) {
      setStatus("Nie mogę zapisać — pamięć przeglądarki jest zablokowana.");
      return false;
    }
  }

  function formatDate(iso) {
    var parts = iso.split("-").map(Number);
    if (parts.length !== 3 || !parts[0]) return iso;
    return new Intl.DateTimeFormat("pl-PL", {
      day: "numeric",
      month: "short",
      year: "numeric"
    }).format(new Date(parts[0], parts[1] - 1, parts[2]));
  }

  function formatDelta(delta) {
    var abs = Math.abs(Math.round(delta));
    if (abs < 1) return "ten sam czas co poprzednio";
    var clock = abs >= 60 ? formatClock(abs) : abs + " s";
    return delta < 0 ? "o " + clock + " szybciej niż poprzednio" : "o " + clock + " wolniej niż poprzednio";
  }

  function renderRecords() {
    recordsEl.replaceChildren();
    recordsEmpty.hidden = records.length > 0;
    records.forEach(function (rec) {
      var li = document.createElement("li");
      var text = document.createElement("div");
      var name = document.createElement("p");
      name.className = "rec-name";
      name.textContent = rec.name;
      var meta = document.createElement("p");
      meta.className = "rec-meta";
      meta.textContent = formatDate(rec.at) + " · " + formatLen(rec.km, unit) + " · " +
        formatClock(rec.seconds) + " · " + formatClock(paceFromPerKm(rec.seconds / rec.km, unit)) + perShort();
      text.append(name, meta);
      var prev = previousSame(records, rec);
      if (prev) {
        var delta = document.createElement("p");
        delta.className = "rec-delta";
        delta.textContent = formatDelta(rec.seconds - prev.seconds);
        text.append(delta);
      }
      var actions = document.createElement("div");
      actions.className = "rec-actions";
      var loadBtn = document.createElement("button");
      loadBtn.type = "button";
      loadBtn.textContent = "Wczytaj";
      loadBtn.addEventListener("click", function () {
        applying = true;
        setMode("pace");
        unitSelect.value = unit;
        distanceEl.value = formatInputNumber(distanceFromKm(rec.km, unit));
        writeTime(rec.seconds);
        paceMin.value = "";
        paceSec.value = "";
        applying = false;
        calculate();
        setStatus("Wczytano zapisany wynik.");
        var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        document.getElementById("kalkulator").scrollIntoView({
          behavior: reduce ? "auto" : "smooth",
          block: "start"
        });
      });
      var delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.textContent = "Usuń";
      delBtn.addEventListener("click", function () {
        if (delBtn.dataset.armed !== "1") {
          delBtn.dataset.armed = "1";
          delBtn.classList.add("danger");
          delBtn.textContent = "Potwierdź";
          setTimeout(function () {
            if (!delBtn.isConnected) return;
            delBtn.dataset.armed = "0";
            delBtn.classList.remove("danger");
            delBtn.textContent = "Usuń";
          }, 2500);
          return;
        }
        records = records.filter(function (item) { return item.id !== rec.id; });
        persistRecords();
        renderRecords();
        setStatus("Usunięto wynik.");
      });
      actions.append(loadBtn, delBtn);
      li.append(text, actions);
      recordsEl.append(li);
    });
  }

  function onUnitChange() {
    var next = unitSelect.value === "mi" ? "mi" : "km";
    var prev = unit;
    if (next === prev) return;
    var distRaw = readPlainNumber(distanceEl);
    var paceRaw = readPaceParts();
    unit = next;
    updateLabels();
    fillIntervals(true);
    applying = true;
    if (last && last.ok) {
      writeAll(last);
    } else {
      if (typeof distRaw === "number" && distRaw > 0) {
        var km = prev === "mi" ? distRaw * KM_PER_MI : distRaw;
        distanceEl.value = formatInputNumber(distanceFromKm(km, unit));
      }
      if (paceRaw.seconds > 0) {
        var perKm = paceToPerKm(paceRaw.seconds, prev);
        writePace(paceFromPerKm(perKm, unit));
      }
    }
    applying = false;
    calculate();
    renderRecords();
  }

  function storageBlocked() {
    try {
      localStorage.setItem(RECORDS_KEY + "-probe", "1");
      localStorage.removeItem(RECORDS_KEY + "-probe");
      return false;
    } catch (err) {
      return true;
    }
  }

  form.addEventListener("submit", function (event) { event.preventDefault(); });

  [distanceEl, hours, minutes, secondsEl, paceMin, paceSec, expEl, fasterEl].forEach(function (el) {
    el.addEventListener("input", function () {
      if (!applying) calculate();
    });
  });

  intervalEl.addEventListener("change", function () {
    if (!applying) calculate();
  });

  document.querySelectorAll('input[name="mode"]').forEach(function (input) {
    input.addEventListener("change", function () {
      if (applying) return;
      if (last && last.ok) {
        applying = true;
        writeAll(last);
        applying = false;
      }
      calculate();
    });
  });

  unitSelect.addEventListener("change", onUnitChange);

  chips.addEventListener("click", function (event) {
    var btn = event.target.closest("button");
    if (!btn) return;
    var km = Number(btn.dataset.km);
    applying = true;
    distanceEl.value = formatInputNumber(distanceFromKm(km, unit));
    if (currentMode() === "distance") setMode("pace");
    applying = false;
    calculate();
  });

  document.getElementById("example").addEventListener("click", function () {
    applying = true;
    unit = "km";
    unitSelect.value = "km";
    setMode("pace");
    updateLabels();
    fillIntervals(false);
    distanceEl.value = "10";
    hours.value = "";
    minutes.value = "50";
    secondsEl.value = "0";
    paceMin.value = "";
    paceSec.value = "";
    if (!expEl.value.trim()) expEl.value = "1,06";
    if (!fasterEl.value.trim()) fasterEl.value = "0";
    applying = false;
    calculate();
    setStatus("Przykład: 10 km w 50 minut.");
  });

  document.getElementById("copy").addEventListener("click", function () {
    if (!last || !last.ok) {
      setStatus("Najpierw policz wynik.");
      return;
    }
    var text = summary(last);
    var done = function () { setStatus("Skopiowano."); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () {
        fallbackCopy(text, done);
      });
    } else {
      fallbackCopy(text, done);
    }
  });

  function fallbackCopy(text, done) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-999px";
    document.body.append(area);
    area.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
    area.remove();
    if (ok) done();
    else setStatus("Nie udało się skopiować. Zaznacz wynik ręcznie.");
  }

  document.getElementById("save-open").addEventListener("click", function () {
    if (!last || !last.ok) {
      setStatus("Najpierw policz wynik.");
      return;
    }
    if (storageBlocked()) {
      setStatus("Nie mogę zapisać — pamięć przeglądarki jest zablokowana.");
      return;
    }
    saveName.value = raceToleranceName(last.km);
    saveBox.hidden = false;
    saveName.focus();
    saveName.select();
  });

  document.getElementById("save-cancel").addEventListener("click", function () {
    saveBox.hidden = true;
  });

  document.getElementById("save-confirm").addEventListener("click", function () {
    if (!last || !last.ok) return;
    var rec = validRecord({
      id: uid(),
      name: saveName.value,
      km: last.km,
      seconds: Math.round(last.seconds),
      at: todayISO(),
      created: Date.now()
    });
    if (!rec) {
      setStatus("Tego wyniku nie da się zapisać.");
      return;
    }
    records.unshift(rec);
    if (records.length > 100) records.length = 100;
    if (!persistRecords()) return;
    saveBox.hidden = true;
    renderRecords();
    setStatus("Zapisano w tej przeglądarce.");
  });

  document.getElementById("export").addEventListener("click", function () {
    if (!records.length) {
      setStatus("Nie ma jeszcze zapisanych wyników.");
      return;
    }
    var blob = new Blob([JSON.stringify({ version: 1, records: records }, null, 2)], {
      type: "application/json"
    });
    var link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "tempo-wyniki.json";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
  });

  document.getElementById("import").addEventListener("change", function (event) {
    var file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    var reader = new FileReader();
    reader.onerror = function () { setStatus("Nie udało się odczytać pliku."); };
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result));
        var list = Array.isArray(parsed) ? parsed : parsed && parsed.records;
        if (!Array.isArray(list)) throw new Error("format");
        var valid = list.map(validRecord).filter(Boolean);
        if (!valid.length) {
          setStatus("Brak poprawnych wyników w pliku.");
          return;
        }
        valid.forEach(function (rec) {
          var idx = records.findIndex(function (item) { return item.id === rec.id; });
          if (idx >= 0) records[idx] = rec;
          else records.push(rec);
        });
        records.sort(function (a, b) { return b.created - a.created; });
        if (records.length > 100) records.length = 100;
        if (!persistRecords()) return;
        renderRecords();
        setStatus("Wczytano plik z wynikami.");
      } catch (err) {
        setStatus("Nie rozpoznaję tego pliku JSON.");
      }
    };
    reader.readAsText(file);
  });

  function renderNet() {
    netEl.textContent = navigator.onLine
      ? "Działa lokalnie. Nic nie jest wysyłane."
      : "Brak internetu. Kalkulator i zapisane wyniki działają dalej.";
  }

  window.addEventListener("online", renderNet);
  window.addEventListener("offline", renderNet);

  renderChips();
  fillIntervals(false);
  loadRecords();
  loadDraft();
  renderRecords();
  renderNet();
  calculate();
})();
