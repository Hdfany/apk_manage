/**
 * 서호 영단어 암기노트 — Google Apps Script Backend
 * Sheet: seoho_vocab_db (13F7LKDw4LVSl4RuK1Hk-i7l3cETjvye2e9MnasJVTVA)
 * Tabs : vocab (A1:R3001), daily_logs (A1:J)
 */

const SHEET_ID = "13F7LKDw4LVSl4RuK1Hk-i7l3cETjvye2e9MnasJVTVA";
const TEST_SHEET_ID = "1p73lDJanQAzdxATNHZLc5tG3ZOrHNA6GiiYOgOXvcx4";
const SHEET_URL = "https://docs.google.com/spreadsheets/d/" + SHEET_ID + "/edit";
const VOCAB_TAB = "vocab";
const LOGS_TAB = "daily_logs";
const SRC_FOLDER_ID = "1ibOrrqsOySc3mu5gWFM75LEhtcAFFmIB";
const INDEX_FILE_ID = "1-KMdAomGiKAzB29GltL38PljnTaz-heN";
const LOG_HEADERS = [
  "date",
  "solved",
  "correct",
  "unknown_ids",
  "solved_ids",
  "status",
  "completed_at",
  "reward_unlocked",
  "reward_cleared",
  "updated_at"
];

function normalizeEnv_(env) {
  return String(env || "").trim().toLowerCase() === "test" ? "test" : "prod";
}
function getSpreadsheet_(env) {
  return SpreadsheetApp.openById(normalizeEnv_(env) === "test" ? TEST_SHEET_ID : SHEET_ID);
}

/**
 * Ensures `daily_logs` tab exists with proper headers and text-formatted date column.
 */
function ensureTabs(env) {
  const ss = getSpreadsheet_(env);
  let logSheet = ss.getSheetByName(LOGS_TAB);
  if (!logSheet) {
    logSheet = ss.insertSheet(LOGS_TAB);
    logSheet.getRange(1, 1, 1, LOG_HEADERS.length).setValues([LOG_HEADERS]);
    logSheet.getRange("A:A").setNumberFormat("@");
    logSheet.setFrozenRows(1);
  } else {
    const firstRow = logSheet.getRange(1, 1, 1, LOG_HEADERS.length).getValues()[0];
    const isEmpty = firstRow.every(function (v) { return String(v || "").trim() === ""; });
    if (isEmpty) {
      logSheet.getRange(1, 1, 1, LOG_HEADERS.length).setValues([LOG_HEADERS]);
      logSheet.setFrozenRows(1);
    }
    logSheet.getRange("A:A").setNumberFormat("@");
  }
  return logSheet;
}

/**
 * Loads the latest non-trashed `Index.html` from `SRC_FOLDER_ID` in Google Drive,
 * falling back to `INDEX_FILE_ID` if none is found via folder lookup.
 */
function loadIndexHtmlFromDrive_() {
  try {
    const folder = DriveApp.getFolderById(SRC_FOLDER_ID);
    const files = folder.getFilesByName("Index.html");
    let latestFile = null;
    let latestTime = -1;
    while (files.hasNext()) {
      const f = files.next();
      if (f.isTrashed && f.isTrashed()) continue;
      const t = f.getLastUpdated ? f.getLastUpdated().getTime() : 0;
      if (t >= latestTime) {
        latestTime = t;
        latestFile = f;
      }
    }
    if (latestFile) {
      return latestFile.getBlob().getDataAsString("UTF-8");
    }
  } catch (folderErr) {
    // Fall through to direct file ID fallback
  }
  const fallback = DriveApp.getFileById(INDEX_FILE_ID);
  return fallback.getBlob().getDataAsString("UTF-8");
}

/**
 * Escapes HTML text for the friendly error fallback page.
 */
function escapeHtml_(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Serves the single-page HTML web app directly from Google Drive `Index.html`.
 * Student URL: .../exec
 * Parent Admin URL: .../exec?mode=admin
 */
function doGet(e) {
  if (e && e.parameter && e.parameter.action === "searchExternalWord") {
    const q = String(e.parameter.q || e.parameter.query || e.parameter.word || "").trim();
    const res = searchExternalWord(q);
    return ContentService.createTextOutput(JSON.stringify(res))
      .setMimeType(ContentService.MimeType.JSON);
  }
  const mode = (e && e.parameter && e.parameter.mode === "admin") ? "admin" : "student";
  try {
    let html = loadIndexHtmlFromDrive_();
    // Replace any legacy template placeholders cleanly without HtmlTemplate evaluation
    html = html.replace(/<\?=\s*INITIAL_MODE\s*\?>/g, mode);
    html = html.replace(/<\?=\s*SHEET_URL\s*\?>/g, SHEET_URL);

    // Inject runtime globals right after <head> so Index.html picks up mode/sheet URL immediately
    const injectScript =
      "<script>window.__INITIAL_MODE__ = " + JSON.stringify(mode) +
      "; window.__SHEET_URL__ = " + JSON.stringify(SHEET_URL) + ";<\/script>";
    if (/<head[^>]*>/i.test(html)) {
      html = html.replace(/<head[^>]*>/i, function (m) { return m + injectScript; });
    } else {
      html = injectScript + html;
    }

    return HtmlService.createHtmlOutput(html)
      .setTitle("서호 영단어 암기노트")
      .addMetaTag("viewport", "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover")
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } catch (err) {
    const errMsg = escapeHtml_(err && err.message ? err.message : err);
    const errHtml =
      '<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<title>서호 영단어 암기노트 — 불러오기 오류</title>' +
      '<style>body{font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;padding:24px;margin:0}' +
      '.box{max-width:480px;margin:40px auto;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;box-shadow:0 4px 16px rgba(15,23,42,.06)}' +
      'h1{font-size:18px;margin:0 0 10px}p{font-size:14px;line-height:1.6;color:#475569;margin:0 0 12px}' +
      '.code{font-family:monospace;font-size:12px;background:#f1f5f9;padding:10px;border-radius:8px;word-break:break-all;color:#b91c1c}</style>' +
      '</head><body><div class="box">' +
      '<h1>Index.html 파일을 불러오지 못했어요</h1>' +
      '<p>Google Drive의 <b>03_src</b> 폴더에 <b>Index.html</b> 파일이 있는지, 그리고 Apps Script의 Drive 읽기 권한이 허용되었는지 확인해 주세요.</p>' +
      '<div class="code">' + errMsg + '</div>' +
      '</div></body></html>';
    return HtmlService.createHtmlOutput(errHtml)
      .setTitle("서호 영단어 암기노트 — 오류")
      .addMetaTag("viewport", "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover")
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
}

/**
 * Helper to normalize a sheet cell into an exact YYYY-MM-DD string (local script TZ).
 */
function cellToDateKey_(val) {
  if (!val) return "";
  if (val instanceof Date && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, Session.getScriptTimeZone() || "Asia/Seoul", "yyyy-MM-dd");
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return s;
}

function nowStamp_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "Asia/Seoul", "yyyy-MM-dd HH:mm:ss");
}

function parseIdList_(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.map(String).filter(Boolean);
  return String(val)
    .split(",")
    .map(function (s) { return s.trim(); })
    .filter(Boolean);
}

/**
 * Reads live progress + image_file_id overrides from `vocab` and all rows from `daily_logs`.
 * Note: Never modifies existing `vocab` rows (preserves E1909 plain text "true").
 */
function getInitialState(env) {
  const ss = getSpreadsheet_(env);
  const vocabSheet = ss.getSheetByName(VOCAB_TAB);
  const logSheet = ensureTabs(env);

  const imageMap = {};
  const reviewQueue = [];
  const wordStats = {};
  const wordSynonyms = {};
  const customWords = [];

  if (vocabSheet) {
    const lastRow = vocabSheet.getLastRow();
    if (lastRow >= 2) {
      // Columns A..U (1..21): A=id..R=memo, S=synonym1, T=synonym2, U=synonym3
      const readCols = Math.max(21, vocabSheet.getLastColumn());
      const values = vocabSheet.getRange(2, 1, lastRow - 1, readCols).getValues();
      for (let i = 0; i < values.length; i++) {
        const r = values[i];
        const id = String(r[0] || "").trim();
        if (!id) continue;

        const imgId = String(r[11] || "").trim();
        if (imgId) {
          imageMap[id] = imgId;
        }

        const synList = [];
        for (let si = 18; si <= 20; si++) {
          const sv = String(r[si] || "").trim();
          if (sv && synList.indexOf(sv) === -1) synList.push(sv);
        }
        if (synList.length > 0 && !/^C\d+$/i.test(id)) {
          wordSynonyms[id] = synList;
        }

        const unknownFlag = String(r[12] || "").trim().toUpperCase();
        const wrongCount = Number(r[13]) || 0;
        const correctCount = Number(r[14]) || 0;
        const lastReviewed = cellToDateKey_(r[15]);
        const studyStatus = String(r[16] || "NEW").trim().toUpperCase();

        if (unknownFlag === "Y" && studyStatus !== "MASTERED") {
          reviewQueue.push(id);
        }

        if (wrongCount > 0 || correctCount > 0 || lastReviewed || unknownFlag === "Y" || studyStatus !== "NEW") {
          wordStats[id] = {
            wrong: wrongCount,
            correct: correctCount,
            lastReviewed: lastReviewed,
            unknownFlag: unknownFlag === "Y" ? "Y" : "N",
            studyStatus: studyStatus
          };
        }

        if (/^C\d+$/i.test(id)) {
          const meta = parseCustomMemo_(r[17]);
          customWords.push({
            id: id,
            word: String(r[3] || "").trim(),
            meaning: String(r[4] || "").trim(),
            pos: String(r[5] || "기타").trim(),
            tier: "CUSTOM",
            category: String(r[6] || "외부검색").trim(),
            length: Number(r[7]) || String(r[3] || "").trim().length,
            imageFileId: imgId,
            ipa: meta.ipa || "",
            exampleEn: meta.exampleEn || "",
            exampleKo: meta.exampleKo || "",
            defKo: meta.defKo || ""
          });
        }
      }
    }
  }

  const dailyLogs = {};
  const logLastRow = logSheet.getLastRow();
  if (logLastRow >= 2) {
    const logValues = logSheet.getRange(2, 1, logLastRow - 1, 10).getValues();
    for (let j = 0; j < logValues.length; j++) {
      const lr = logValues[j];
      const dateKey = cellToDateKey_(lr[0]);
      if (!dateKey) continue;

      const unknownIds = parseIdList_(lr[3]);
      const solvedIds = parseIdList_(lr[4]);
      const solved = Number(lr[1]) || 0;
      const correct = Number(lr[2]) || 0;
      const status = String(lr[5] || (unknownIds.length >= 5 || solved >= 20 ? "success" : (solved > 0 ? "partial" : "fail"))).trim();
      const completedAt = lr[6] ? String(lr[6]).trim() : null;
      const rewardUnlocked = String(lr[7]).toUpperCase() === "TRUE" || lr[7] === true || status === "success";
      const rewardCleared = String(lr[8]).toUpperCase() === "TRUE" || lr[8] === true;

      dailyLogs[dateKey] = {
        solved: solved,
        correct: correct,
        unknownIds: unknownIds,
        solvedIds: solvedIds,
        status: status,
        completedAt: completedAt || null,
        rewardUnlocked: rewardUnlocked,
        rewardCleared: rewardCleared
      };
    }
  }

  return {
    ok: true,
    serverTime: nowStamp_(),
    imageMap: imageMap,
    reviewQueue: reviewQueue,
    wordStats: wordStats,
    wordSynonyms: wordSynonyms,
    customWords: customWords,
    dailyLogs: dailyLogs
  };
}

/**
 * Finds 1-based row number in `vocab` matching exact word ID in column A.
 */
function findVocabRow_(sheet, wordId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0] || "").trim() === wordId) {
      return i + 2;
    }
  }
  return -1;
}

/**
 * Atomically updates a single word's progress in `vocab` AND upserts today's row in `daily_logs`.
 * Expected payload:
 * {
 *   wordId: "E0001",
 *   outcome: "correct" | "wrong" | "unknown" | "skip",
 *   dateKey: "2026-12-23",
 *   wordStat: { wrong, correct, lastReviewed, unknownFlag, studyStatus },
 *   dayLog: { solved, correct, unknownIds, solvedIds, status, completedAt, rewardUnlocked, rewardCleared }
 * }
 */
function syncAnswerAndLog(payload) {
  if (!payload || !payload.wordId) {
    return { ok: false, error: "MISSING_WORD_ID" };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = getSpreadsheet_(payload.env);
    const vocabSheet = ss.getSheetByName(VOCAB_TAB);
    const logSheet = ensureTabs(payload.env);
    const wordId = String(payload.wordId).trim();
    const dateKey = String(payload.dateKey || cellToDateKey_(new Date())).trim();
    const now = nowStamp_();

    // 1. Update `vocab` progress columns M..Q (cols 13..17)
    if (vocabSheet) {
      const rowNum = findVocabRow_(vocabSheet, wordId);
      if (rowNum >= 2) {
        const cur = vocabSheet.getRange(rowNum, 13, 1, 5).getValues()[0];
        let unknownFlag = String(cur[0] || "N").trim().toUpperCase();
        let wrongCount = Number(cur[1]) || 0;
        let correctCount = Number(cur[2]) || 0;
        let lastReviewed = cellToDateKey_(cur[3]);
        let studyStatus = String(cur[4] || "NEW").trim().toUpperCase();

        if (payload.outcome === "correct" || payload.outcome === "skip") {
          correctCount += 1;
          if (studyStatus === "NEW") studyStatus = "LEARNING";
        } else if (payload.outcome === "unknown") {
          unknownFlag = "Y";
          wrongCount += 1;
          studyStatus = "UNKNOWN";
        } else if (payload.outcome === "wrong") {
          wrongCount += 1;
          if (studyStatus === "NEW") studyStatus = "LEARNING";
        }

        if (payload.wordStat && typeof payload.wordStat === "object") {
          if (typeof payload.wordStat.wrong === "number") wrongCount = Math.max(wrongCount, payload.wordStat.wrong);
          if (typeof payload.wordStat.correct === "number") correctCount = Math.max(correctCount, payload.wordStat.correct);
          if (payload.wordStat.unknownFlag === "Y") unknownFlag = "Y";
          if (payload.wordStat.unknownFlag === "N" && payload.outcome !== "unknown") unknownFlag = "N";
          if (payload.wordStat.studyStatus) studyStatus = String(payload.wordStat.studyStatus).toUpperCase();
        }
        lastReviewed = dateKey;

        // Text-safe date prefix with apostrophe so Google Sheets stores exact string
        const range = vocabSheet.getRange(rowNum, 13, 1, 5);
        range.setValues([[
          unknownFlag,
          wrongCount,
          correctCount,
          "'" + lastReviewed,
          studyStatus
        ]]);
      }
    }

    // 2. Upsert `daily_logs` row for dateKey
    if (payload.dayLog && typeof payload.dayLog === "object" && /^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      const dl = payload.dayLog;
      const unknownIdsStr = parseIdList_(dl.unknownIds).join(",");
      const solvedIdsStr = parseIdList_(dl.solvedIds).join(",");
      const solved = Number(dl.solved) || 0;
      const correct = Number(dl.correct) || 0;
      const status = String(dl.status || (parseIdList_(dl.unknownIds).length >= 5 || solved >= 20 ? "success" : (solved > 0 ? "partial" : "fail")));
      const completedAt = dl.completedAt ? ("'" + String(dl.completedAt)) : "";
      const rewardUnlocked = Boolean(dl.rewardUnlocked);
      const rewardCleared = Boolean(dl.rewardCleared);

      const rowValues = [[
        "'" + dateKey,
        solved,
        correct,
        unknownIdsStr,
        solvedIdsStr,
        status,
        completedAt,
        rewardUnlocked,
        rewardCleared,
        "'" + now
      ]];

      const logLastRow = logSheet.getLastRow();
      let targetRow = -1;
      if (logLastRow >= 2) {
        const dates = logSheet.getRange(2, 1, logLastRow - 1, 1).getValues();
        for (let i = 0; i < dates.length; i++) {
          if (cellToDateKey_(dates[i][0]) === dateKey) {
            targetRow = i + 2;
            break;
          }
        }
      }
      if (targetRow >= 2) {
        logSheet.getRange(targetRow, 1, 1, 10).setValues(rowValues);
      } else {
        logSheet.appendRow(rowValues[0]);
        const newRow = logSheet.getLastRow();
        logSheet.getRange(newRow, 1).setNumberFormat("@");
      }
    }

    return { ok: true, syncedAt: now, wordId: wordId, dateKey: dateKey };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Updates `unknown_flag` and `study_status` (e.g. marking a word MASTERED in the Review tab).
 */
function updateWordStatus(payload) {
  if (!payload || !payload.wordId) {
    return { ok: false, error: "MISSING_WORD_ID" };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = getSpreadsheet_(payload.env);
    const vocabSheet = ss.getSheetByName(VOCAB_TAB);
    if (!vocabSheet) return { ok: false, error: "VOCAB_TAB_MISSING" };

    const wordId = String(payload.wordId).trim();
    const rowNum = findVocabRow_(vocabSheet, wordId);
    if (rowNum < 2) return { ok: false, error: "WORD_NOT_FOUND" };

    const unknownFlag = payload.unknownFlag === "Y" ? "Y" : "N";
    const studyStatus = String(payload.studyStatus || (unknownFlag === "Y" ? "UNKNOWN" : "MASTERED")).trim().toUpperCase();
    const lastReviewed = String(payload.dateKey || cellToDateKey_(new Date())).trim();

    vocabSheet.getRange(rowNum, 13).setValue(unknownFlag); // col M
    vocabSheet.getRange(rowNum, 16).setValue("'" + lastReviewed); // col P
    vocabSheet.getRange(rowNum, 17).setValue(studyStatus); // col Q

    return { ok: true, syncedAt: nowStamp_(), wordId: wordId, unknownFlag: unknownFlag, studyStatus: studyStatus };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Handles POST requests (e.g. action=searchExternalWord).
 */
function doPost(e) {
  try {
    let payload = {};
    if (e && e.postData && e.postData.contents) {
      payload = JSON.parse(e.postData.contents);
    } else if (e && e.parameter) {
      payload = e.parameter;
    }
    if (payload && payload.action === "searchExternalWord") {
      const q = String(payload.q || payload.query || payload.word || "").trim();
      return ContentService.createTextOutput(JSON.stringify(searchExternalWord(q)))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (payload && payload.action === "saveCustomWord") {
      return ContentService.createTextOutput(JSON.stringify(saveCustomWord(payload.candidate || payload)))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (payload && payload.action === "deleteCustomWord") {
      return ContentService.createTextOutput(JSON.stringify(deleteCustomWord(payload.id || payload.wordId || "", payload.env)))
        .setMimeType(ContentService.MimeType.JSON);
    }
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: "UNKNOWN_ACTION" }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err && err.message ? err.message : err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function isCustomId_(id) {
  return /^C\d+$/i.test(String(id || "").trim());
}

function stripHtmlTags_(str) {
  return String(str || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function parseCustomMemo_(val) {
  if (!val) return {};
  const s = String(val).trim();
  if (!s) return {};
  try {
    const obj = JSON.parse(s);
    if (obj && typeof obj === "object") return obj;
  } catch (e) {}
  return {};
}

function mapPosToKo_(pos) {
  const key = String(pos || "").trim().toLowerCase();
  const map = {
    noun: "명사",
    verb: "동사",
    adjective: "형용사",
    adverb: "부사",
    preposition: "전치사",
    conjunction: "접속사",
    pronoun: "대명사",
    interjection: "감탄사",
    determiner: "한정사",
    article: "관사",
    phrase: "숙어/표현",
    acronym: "약어",
    abbreviation: "약어",
    contraction: "축약형"
  };
  return map[key] || (key ? key : "기타");
}

var _lastTranslateError_ = "";
function safeTranslate_(text, sourceLang, targetLang) {
  const t = String(text || "").trim();
  if (!t) return "";
  try {
    return String(LanguageApp.translate(t, sourceLang, targetLang) || "").trim();
  } catch (e) {
    _lastTranslateError_ = String(e && e.message ? e.message : e);
    return "";
  }
}

function buildVocabHeaderIndex_(sheet) {
  const colCount = Math.max(21, sheet.getLastColumn());
  const headers = sheet.getRange(1, 1, 1, colCount).getValues()[0];
  const map = {};
  for (let i = 0; i < headers.length; i++) {
    const key = String(headers[i] || "").trim().toLowerCase();
    if (key) map[key] = i;
  }
  return { map: map, colCount: colCount };
}

function getVocabCols_(hMap) {
  return {
    colId: (hMap.id !== undefined) ? hMap.id : 0,
    colGroup: (hMap.group !== undefined) ? hMap.group : 1,
    colTier: (hMap.tier !== undefined) ? hMap.tier : 2,
    colWord: (hMap.word !== undefined) ? hMap.word : 3,
    colMeaning: (hMap.meaning !== undefined) ? hMap.meaning : 4,
    colPos: (hMap.pos !== undefined) ? hMap.pos : 5,
    colCategory: (hMap.category !== undefined) ? hMap.category : 6,
    colLength: (hMap.length !== undefined) ? hMap.length : 7,
    colFirst: (hMap.first_letter !== undefined) ? hMap.first_letter : 8,
    colVisual: (hMap.visual_quiz_ok !== undefined) ? hMap.visual_quiz_ok : 9,
    colImgFile: (hMap.image_filename !== undefined) ? hMap.image_filename : 10,
    colImgId: (hMap.image_file_id !== undefined) ? hMap.image_file_id : 11,
    colUnknown: (hMap.unknown_flag !== undefined) ? hMap.unknown_flag : 12,
    colWrong: (hMap.wrong_count !== undefined) ? hMap.wrong_count : 13,
    colCorrect: (hMap.correct_count !== undefined) ? hMap.correct_count : 14,
    colLastRev: (hMap.last_reviewed !== undefined) ? hMap.last_reviewed : 15,
    colStatus: (hMap.study_status !== undefined) ? hMap.study_status : 16,
    colMemo: (hMap.memo !== undefined) ? hMap.memo : 17,
    colSyn1: (hMap.synonym1 !== undefined) ? hMap.synonym1 : 18,
    colSyn2: (hMap.synonym2 !== undefined) ? hMap.synonym2 : 19,
    colSyn3: (hMap.synonym3 !== undefined) ? hMap.synonym3 : 20
  };
}

/**
 * Fetches up to `limit` candidates from dictionaryapi.dev.
 */
const DICT_HEADERS_ = {
  "User-Agent": "SeohoVocabApp/1.0 (https://github.com/Hdfany/Seoho_Voca; contact@seohovocab.app)",
  "Accept": "application/json"
};

function mapDatamusePos_(tag) {
  const t = String(tag || "").trim().toLowerCase();
  if (t === "n") return "명사";
  if (t === "v") return "동사";
  if (t === "adj") return "형용사";
  if (t === "adv") return "부사";
  if (t === "u") return "기타";
  return mapPosToKo_(t);
}

/**
 * Fetches exact-match definitions from Datamuse API (free, no key, very reliable on GAS).
 */
function fetchDatamuseCandidates_(enWord, limit, stats) {
  const out = [];
  const target = String(enWord || "").trim().toLowerCase();
  try {
    const url = "https://api.datamuse.com/words?sp=" + encodeURIComponent(target) + "&md=dp&max=5";
    const resp = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true,
      followRedirects: true,
      headers: DICT_HEADERS_
    });
    const code = resp.getResponseCode();
    if (stats) stats.dmCode = code;
    if (code !== 200) return out;
    const data = JSON.parse(resp.getContentText() || "[]");
    if (!Array.isArray(data)) return out;
    for (let i = 0; i < data.length && out.length < limit; i++) {
      const entry = data[i];
      if (!entry || !entry.word) continue;
      // Strict exact match so typos like "follish" never match "foolish"
      if (String(entry.word).trim().toLowerCase() !== target) continue;
      const defs = Array.isArray(entry.defs) ? entry.defs : [];
      for (let d = 0; d < defs.length && out.length < limit; d++) {
        const raw = String(defs[d] || "").trim();
        if (!raw) continue;
        const tabIdx = raw.indexOf("\t");
        const posTag = tabIdx >= 0 ? raw.slice(0, tabIdx) : "";
        const defText = (tabIdx >= 0 ? raw.slice(tabIdx + 1) : raw).trim();
        if (!defText) continue;
        if (out.some(function (x) { return x.defEn.toLowerCase() === defText.toLowerCase(); })) continue;
        out.push({
          word: String(entry.word).trim(),
          ipa: "",
          pos: mapDatamusePos_(posTag),
          defEn: defText,
          exampleEn: "",
          source: "datamuse"
        });
      }
    }
  } catch (e) {
    if (stats) stats.dmErr = String(e && e.message ? e.message : e).slice(0, 80);
  }
  if (stats) stats.dmCount = out.length;
  return out;
}

/**
 * Lightweight batch EN->KO translation endpoint for browser direct-fetch fallback.
 */
function normalizeTranslatedEnQueries_(rawText) {
  const cleaned = String(rawText || "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/^["'“”‘’\s]+|["'“”‘’.,!?;:\s]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return [];

  // Strip leading infinitive/article prefixes repeatedly (e.g., "to execute", "a pet", "the architect")
  let stripped = cleaned;
  for (let i = 0; i < 3; i++) {
    const next = stripped.replace(/^(to|a|an|the)\s+/i, "").trim();
    if (next === stripped) break;
    stripped = next;
  }

  const out = [];
  const pushUnique = function (term) {
    const t = String(term || "").trim().toLowerCase();
    if (!t || t.length < 2) return;
    if (out.indexOf(t) === -1) out.push(t);
  };

  pushUnique(stripped);
  if (stripped !== cleaned && stripped.indexOf(" ") === -1) {
    // already added
  } else {
    const stopWords = { a: 1, an: 1, the: 1, to: 1, of: 1, in: 1, on: 1, at: 1, for: 1, with: 1, by: 1, from: 1, be: 1, do: 1, is: 1, are: 1, and: 1, or: 1, it: 1 };
    const tokens = stripped.split(/\s+/).filter(function (w) {
      return w.length >= 2 && !stopWords[w] && /^[a-z][a-z'-]*$/.test(w);
    });
    // Prefer full core word(s), up to 3 total search terms
    for (let j = 0; j < tokens.length && out.length < 3; j++) {
      pushUnique(tokens[j]);
    }
    if (tokens.length >= 2 && out.length < 3) {
      pushUnique(tokens[tokens.length - 1]);
    }
  }
  return out.slice(0, 3);
}

function translateTexts(texts, sourceLang, targetLang) {
  if (!Array.isArray(texts)) return { ok: false, results: [] };
  const src = String(sourceLang || "en").trim() || "en";
  const tgt = String(targetLang || "ko").trim() || "ko";
  const out = [];
  for (let i = 0; i < Math.min(texts.length, 10); i++) {
    out.push(safeTranslate_(String(texts[i] || ""), src, tgt));
  }
  return { ok: true, results: out };
}

function fetchDictionaryApiCandidates_(enWord, limit, stats) {
  const out = [];
  try {
    const apiUrl = "https://api.dictionaryapi.dev/api/v2/entries/en/" + encodeURIComponent(enWord);
    const resp = UrlFetchApp.fetch(apiUrl, { muteHttpExceptions: true, followRedirects: true, headers: DICT_HEADERS_ });
    const code = resp.getResponseCode();
    if (stats) stats.dictApiCode = code;
    if (code !== 200) return out;
    const data = JSON.parse(resp.getContentText() || "[]");
    if (!Array.isArray(data) || data.length === 0) return out;

    // Collect across ALL returned entries (not just data[0])
    const allMeanings = [];
    let apiWord = enWord;
    let ipa = "";
    for (let e = 0; e < data.length; e++) {
      const entry = data[e];
      if (!entry) continue;
      if (e === 0 && entry.word) apiWord = String(entry.word).trim();
      if (!ipa) {
        if (entry.phonetic) {
          ipa = String(entry.phonetic).trim();
        } else if (Array.isArray(entry.phonetics)) {
          for (let p = 0; p < entry.phonetics.length; p++) {
            if (entry.phonetics[p] && entry.phonetics[p].text) {
              ipa = String(entry.phonetics[p].text).trim();
              break;
            }
          }
        }
      }
      if (Array.isArray(entry.meanings)) {
        for (let em = 0; em < entry.meanings.length; em++) {
          allMeanings.push(entry.meanings[em]);
        }
      }
    }

    // First pass: pick top definition from each part of speech (prefers one with example)
    for (let m = 0; m < allMeanings.length && out.length < limit; m++) {
      const mObj = allMeanings[m];
      const defs = Array.isArray(mObj.definitions) ? mObj.definitions : [];
      if (defs.length === 0) continue;
      let picked = defs[0];
      for (let d = 0; d < defs.length; d++) {
        if (defs[d] && defs[d].example) {
          picked = defs[d];
          break;
        }
      }
      if (!picked || !picked.definition) continue;
      const defStr = String(picked.definition || "").trim();
      if (out.some(function (x) { return x.defEn.toLowerCase() === defStr.toLowerCase(); })) continue;
      out.push({
        word: apiWord,
        ipa: ipa,
        pos: mapPosToKo_(mObj.partOfSpeech),
        defEn: defStr,
        exampleEn: String(picked.example || "").trim(),
        source: "dictionaryapi"
      });
    }
    // Second pass: fill remaining slots with additional distinct definitions
    for (let m = 0; m < allMeanings.length && out.length < limit; m++) {
      const mObj = allMeanings[m];
      const defs = Array.isArray(mObj.definitions) ? mObj.definitions : [];
      const posKo = mapPosToKo_(mObj.partOfSpeech);
      for (let d = 0; d < defs.length && out.length < limit; d++) {
        const defText = String((defs[d] && defs[d].definition) || "").trim();
        if (!defText) continue;
        if (out.some(function (x) { return x.defEn.toLowerCase() === defText.toLowerCase(); })) continue;
        out.push({
          word: apiWord,
          ipa: ipa,
          pos: posKo,
          defEn: defText,
          exampleEn: String((defs[d] && defs[d].example) || "").trim(),
          source: "dictionaryapi"
        });
      }
    }
  } catch (e) {
    if (stats) stats.dictApiErr = String(e && e.message ? e.message : e).slice(0, 80);
  }
  if (stats) stats.dictApiCount = out.length;
  return out;
}

/**
 * Fetches up to `limit` definitions from Wiktionary REST API (great for slang/acronyms like "yolo").
 */
function fetchWiktionaryCandidates_(enWord, limit, stats) {
  const out = [];
  const tryVariants = [enWord];
  const upper = enWord.toUpperCase();
  const titled = enWord.charAt(0).toUpperCase() + enWord.slice(1);
  if (tryVariants.indexOf(upper) === -1) tryVariants.push(upper);
  if (tryVariants.indexOf(titled) === -1) tryVariants.push(titled);
  for (let v = 0; v < tryVariants.length && out.length < limit; v++) {
    const queryTerm = tryVariants[v];
    try {
      const url = "https://en.wiktionary.org/api/rest_v1/page/definition/" + encodeURIComponent(queryTerm);
      const resp = UrlFetchApp.fetch(url, {
        muteHttpExceptions: true,
        followRedirects: true,
        headers: DICT_HEADERS_
      });
      const code = resp.getResponseCode();
      if (stats && (stats.wikiCode === undefined || code === 200)) stats.wikiCode = code;
      if (code !== 200) continue;
      const data = JSON.parse(resp.getContentText() || "{}");
      const enEntries = Array.isArray(data.en) ? data.en : [];
      for (let i = 0; i < enEntries.length && out.length < limit; i++) {
        const entry = enEntries[i];
        const posKo = mapPosToKo_(entry.partOfSpeech);
        const defs = Array.isArray(entry.definitions) ? entry.definitions : [];
        for (let d = 0; d < defs.length && out.length < limit; d++) {
          const rawDef = defs[d] && defs[d].definition ? stripHtmlTags_(defs[d].definition) : "";
          if (!rawDef) continue;
          const dup = out.some(function (x) { return x.defEn.toLowerCase() === rawDef.toLowerCase(); });
          if (dup) continue;
          let exEn = "";
          if (Array.isArray(defs[d].examples) && defs[d].examples.length > 0) {
            exEn = stripHtmlTags_(defs[d].examples[0]);
          } else if (Array.isArray(defs[d].parsedExamples) && defs[d].parsedExamples.length > 0) {
            exEn = stripHtmlTags_(defs[d].parsedExamples[0].example || "");
          }
          out.push({
            word: enWord,
            ipa: "",
            pos: posKo,
            defEn: rawDef,
            exampleEn: exEn,
            source: "wiktionary"
          });
        }
      }
    } catch (e) {}
  }
  return out;
}

/**
 * READ-ONLY external dictionary candidate search.
 * Never writes to `vocab` automatically; returns multiple candidates for user selection.
 */
function levenshtein_(a, b) {
  const s = String(a || "").toLowerCase();
  const t = String(b || "").toLowerCase();
  const m = s.length;
  const n = t.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const prev = new Array(n + 1);
  const curr = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const sc = s.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = sc === t.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

function findSimilarWords_(rows, cols, target, maxResults) {
  const q = String(target || "").trim().toLowerCase();
  if (!q || !Array.isArray(rows) || rows.length === 0) return [];
  const maxDist = q.length <= 4 ? 1 : 2;
  const seen = {};
  const matches = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const w = String(row[cols.colWord] || "").trim();
    const wl = w.toLowerCase();
    if (!wl || wl === q || seen[wl]) continue;
    if (Math.abs(wl.length - q.length) > maxDist) continue;
    const d = levenshtein_(q, wl);
    if (d > 0 && d <= maxDist) {
      seen[wl] = true;
      const idStr = String(row[cols.colId] || "").trim();
      matches.push({
        id: idStr,
        word: w,
        meaningKo: String(row[cols.colMeaning] || "").trim(),
        tier: isCustomId_(idStr) ? "CUSTOM" : String(row[cols.colTier] || "").trim(),
        distance: d
      });
    }
  }
  matches.sort(function (x, y) {
    if (x.distance !== y.distance) return x.distance - y.distance;
    const dlx = Math.abs(x.word.length - q.length);
    const dly = Math.abs(y.word.length - q.length);
    if (dlx !== dly) return dlx - dly;
    return x.word.localeCompare(y.word);
  });
  return matches.slice(0, maxResults || 5);
}

function searchExternalWord(rawQuery) {
  _lastTranslateError_ = "";
  const cleaned = String(rawQuery || "").trim();
  if (!cleaned) {
    return { ok: false, errorCode: "EMPTY_QUERY", error: "검색어를 입력해 주세요." };
  }

  const hasKorean = /[\uAC00-\uD7A3\u3131-\u318E]/.test(cleaned);
  let enWord = cleaned.toLowerCase();
  let originalKoMeaning = "";

  let enTerms = [];
  if (hasKorean) {
    originalKoMeaning = cleaned;
    const translatedEn = safeTranslate_(cleaned, "ko", "en");
    if (!translatedEn) {
      return { ok: false, errorCode: _lastTranslateError_ ? "TRANSLATE_ERR" : "KO_TRANSLATE_NOT_FOUND", error: "한글 검색어를 영어로 변환하지 못했어요. 영어 단어로 다시 검색해 주세요.", message: "한글 검색어를 영어로 변환하지 못했어요. 영어 단어로 다시 검색해 주세요." };
    }
    enTerms = normalizeTranslatedEnQueries_(translatedEn);
    enWord = enTerms[0] || "";
  } else {
    enWord = cleaned.replace(/\s+/g, " ").toLowerCase();
    enTerms = enWord ? [enWord] : [];
  }

  if (!enWord) {
    return { ok: false, errorCode: "INVALID_QUERY", error: "유효한 검색어를 입력해 주세요." };
  }

  try {
    let existingItem = null;
    let vocabRows = [];
    let vocabCols = null;
    try {
      const ss = getSpreadsheet_((typeof payload !== "undefined" && payload && payload.env) || (typeof candidate !== "undefined" && candidate && candidate.env) || (typeof env !== "undefined" ? env : undefined));
      const vocabSheet = ss.getSheetByName(VOCAB_TAB);
      if (vocabSheet) {
        const headerInfo = buildVocabHeaderIndex_(vocabSheet);
        const cols = getVocabCols_(headerInfo.map);
        vocabCols = cols;
        const lastRow = vocabSheet.getLastRow();
        if (lastRow >= 2) {
          const existing = vocabSheet.getRange(2, 1, lastRow - 1, headerInfo.colCount).getValues();
          vocabRows = existing;
          const cleanedLower = cleaned.toLowerCase();
          let synExactMatch = null;
          let synPartialMatch = null;
          const makeExistingObj = function (row) {
            const idStr = String(row[cols.colId] || "").trim();
            const isCustom = isCustomId_(idStr);
            const existingTier = String(row[cols.colTier] || "").trim();
            const meta = parseCustomMemo_(row[cols.colMemo]);
            const syns = [];
            [cols.colSyn1, cols.colSyn2, cols.colSyn3].forEach(function (ci) {
              const sv = String(row[ci] || "").trim();
              if (sv && syns.indexOf(sv) === -1) syns.push(sv);
            });
            return {
              id: idStr,
              word: String(row[cols.colWord] || "").trim(),
              meaning: String(row[cols.colMeaning] || "").trim(),
              pos: String(row[cols.colPos] || "기타").trim(),
              tier: isCustom ? "CUSTOM" : existingTier,
              category: String(row[cols.colCategory] || (isCustom ? "외부검색" : "")).trim(),
              isCustom: isCustom,
              ipa: meta.ipa || "",
              exampleEn: meta.exampleEn || "",
              exampleKo: meta.exampleKo || "",
              defKo: meta.defKo || "",
              synonyms: syns
            };
          };

          for (let i = 0; i < existing.length; i++) {
            const row = existing[i];
            const rowWord = String(row[cols.colWord] || "").trim().toLowerCase();
            if (rowWord && (rowWord === enWord || (hasKorean && enTerms.indexOf(rowWord) !== -1))) {
              existingItem = makeExistingObj(row);
              break;
            }
            if (hasKorean) {
              const rowMeaning = String(row[cols.colMeaning] || "").trim().toLowerCase();
              const s1 = String(row[cols.colSyn1] || "").trim().toLowerCase();
              const s2 = String(row[cols.colSyn2] || "").trim().toLowerCase();
              const s3 = String(row[cols.colSyn3] || "").trim().toLowerCase();
              const synVals = [s1, s2, s3].filter(Boolean);
              if (!synExactMatch && (rowMeaning === cleanedLower || synVals.indexOf(cleanedLower) !== -1)) {
                synExactMatch = makeExistingObj(row);
              } else if (!synPartialMatch && (rowMeaning.indexOf(cleanedLower) !== -1 || synVals.some(function (sv) { return sv.indexOf(cleanedLower) !== -1; }))) {
                synPartialMatch = makeExistingObj(row);
              }
            }
          }
          if (!existingItem) {
            existingItem = synExactMatch || synPartialMatch || null;
          }
        }
      }
    } catch (sheetErr) {
      // Non-fatal during read-only candidate search
    }

    const MAX_CANDIDATES = 5;
    const stats = { dictApiCode: 0, dictApiCount: 0, wikiCode: 0, wikiCount: 0, dmCode: 0, dmCount: 0, fallbackUsed: false };
    if (hasKorean) stats.translatedEn = enTerms.join(", ");
    let rawCandidates = [];

    const appendUniqueRaw = function (items) {
      for (let idx = 0; idx < items.length && rawCandidates.length < MAX_CANDIDATES; idx++) {
        const cand = items[idx];
        const dup = rawCandidates.some(function (x) {
          return x.defEn.toLowerCase() === cand.defEn.toLowerCase();
        });
        if (!dup) rawCandidates.push(cand);
      }
    };

    for (let t = 0; t < enTerms.length && rawCandidates.length < MAX_CANDIDATES; t++) {
      const term = enTerms[t];
      const dCands = fetchDictionaryApiCandidates_(term, MAX_CANDIDATES - rawCandidates.length, stats);
      appendUniqueRaw(dCands);

      if (rawCandidates.length < MAX_CANDIDATES) {
        const wikiCands = fetchWiktionaryCandidates_(term, MAX_CANDIDATES - rawCandidates.length, stats);
        stats.wikiCount += wikiCands.length;
        appendUniqueRaw(wikiCands);
      }

      if (rawCandidates.length < MAX_CANDIDATES) {
        const dmCands = fetchDatamuseCandidates_(term, MAX_CANDIDATES - rawCandidates.length, stats);
        appendUniqueRaw(dmCands);
      }
    }

    const candidates = [];
    const wordKoBase = safeTranslate_(enWord, "en", "ko") || originalKoMeaning;
    const seenKey = {};

    for (let c = 0; c < rawCandidates.length; c++) {
      const rc = rawCandidates[c];
      const defKo = rc.defEn ? safeTranslate_(rc.defEn, "en", "ko") : "";
      const exampleKo = rc.exampleEn ? safeTranslate_(rc.exampleEn, "en", "ko") : "";
      const meaningKo = defKo
        ? (defKo.length <= 42 ? defKo : (wordKoBase || defKo.slice(0, 40)))
        : (wordKoBase || originalKoMeaning);
      const dedupeKey = String(rc.pos || "").toLowerCase() + "|" + String(meaningKo || "").toLowerCase() + "|" + String(rc.defEn || "").toLowerCase().slice(0, 36);
      if (seenKey[dedupeKey]) continue;
      seenKey[dedupeKey] = true;
      candidates.push({
        word: rc.word || enWord,
        ipa: rc.ipa || "",
        pos: rc.pos || "기타",
        meaningKo: meaningKo || "",
        defEn: rc.defEn || "",
        defKo: defKo || "",
        exampleEn: rc.exampleEn || "",
        exampleKo: exampleKo || "",
        source: rc.source || "dictionaryapi"
      });
    }

    // Strictly block unverified LanguageApp-only translations so typos (e.g. "follish") are never saved as real words.
    if (candidates.length === 0 && !existingItem) {
      const suggestions = (!hasKorean && vocabRows.length > 0 && vocabCols)
        ? findSimilarWords_(vocabRows, vocabCols, enWord, 5)
        : [];
      const dictOutage = (stats.dictApiCode === 0 || stats.dictApiCode === 403 || stats.dictApiCode === 429 || stats.dictApiCode >= 500 || Boolean(stats.dictApiErr));
      const wikiOutage = (stats.wikiCode === 0 || stats.wikiCode === 403 || stats.wikiCode === 429 || stats.wikiCode >= 500);
      const dmOutage = (stats.dmCode === 0 || stats.dmCode === 403 || stats.dmCode === 429 || stats.dmCode >= 500 || Boolean(stats.dmErr));
      if (dictOutage && wikiOutage && dmOutage) {
        return {
          ok: false,
          notFound: false,
          errorCode: "DICT_API_ERROR",
          error: "사전 서버 연결이 원활하지 않아요. 잠시 후 다시 시도해 주세요.",
          message: "사전 서버 연결이 원활하지 않아요. 잠시 후 다시 시도해 주세요.",
          candidates: [],
          suggestions: suggestions,
          debug: stats
        };
      }
      if (hasKorean) {
        return {
          ok: false,
          notFound: true,
          errorCode: "KO_TRANSLATE_NOT_FOUND",
          error: "‘" + cleaned + "’에 해당하는 영단어를 사전에서 찾지 못했어요. 영어 단어로 직접 검색해 보세요.",
          message: "‘" + cleaned + "’에 해당하는 영단어를 사전에서 찾지 못했어요. 영어 단어로 직접 검색해 보세요.",
          candidates: [],
          suggestions: [],
          debug: stats
        };
      }
      return {
        ok: false,
        notFound: true,
        errorCode: "NOT_IN_DICTIONARY",
        error: "사전에 없는 단어이거나 철자가 틀린 것 같아요.",
        message: "사전에 없는 단어이거나 철자가 틀린 것 같아요.",
        candidates: [],
        suggestions: suggestions,
        debug: stats
      };
    }

    return {
      ok: true,
      autoSaved: false,
      query: cleaned,
      enWord: enWord,
      existingItem: existingItem,
      candidates: candidates,
      debug: stats
    };
  } catch (err) {
    return { ok: false, errorCode: "SERVER_ERR", error: String(err && err.message ? err.message : err) };
  }
}

/**
 * Explicitly saves a user-selected external candidate as a new CUSTOM row (`C0001`, ...).
 * Preserves existing 3,000-word rows untouched if a matching base word already exists.
 */
function saveCustomWord(payload) {
  if (!payload || !payload.word) {
    return { ok: false, errorCode: "MISSING_WORD", error: "저장할 단어 정보가 없어요." };
  }
  const wordText = String(payload.word || "").trim();
  const wordLower = wordText.toLowerCase();
  const meaningKo = String(payload.meaningKo || payload.meaning || payload.defKo || "").trim();
  const posKo = String(payload.pos || "기타").trim();
  const ipa = String(payload.ipa || "").trim();
  const defKo = String(payload.defKo || "").trim();
  const exampleEn = String(payload.exampleEn || "").trim();
  const exampleKo = String(payload.exampleKo || "").trim();

  if (!meaningKo && !defKo) {
    return { ok: false, errorCode: "MISSING_MEANING", error: "저장할 뜻 정보가 없어요." };
  }
  const candSource = String(payload.source || "").trim().toLowerCase();
  if (candSource !== "dictionaryapi" && candSource !== "wiktionary" && candSource !== "datamuse") {
    return { ok: false, errorCode: "UNVERIFIED_SOURCE", error: "실제 사전에 등재된 단어만 등록할 수 있어요." };
  }

  const lock = LockService.getScriptLock();
  let hasLock = false;
  try {
    hasLock = lock.tryLock(15000);
    if (!hasLock) {
      return { ok: false, errorCode: "LOCK_TIMEOUT", error: "다른 요청이 처리 중이에요. 잠시 후 다시 시도해 주세요." };
    }

    const ss = getSpreadsheet_((typeof payload !== "undefined" && payload && payload.env) || (typeof candidate !== "undefined" && candidate && candidate.env) || (typeof env !== "undefined" ? env : undefined));
    const vocabSheet = ss.getSheetByName(VOCAB_TAB);
    if (!vocabSheet) {
      return { ok: false, errorCode: "VOCAB_TAB_MISSING", error: "vocab 시트를 찾을 수 없어요." };
    }

    const headerInfo = buildVocabHeaderIndex_(vocabSheet);
    const cols = getVocabCols_(headerInfo.map);
    const lastRow = vocabSheet.getLastRow();
    let maxCustomNum = 0;

    if (lastRow >= 2) {
      const existing = vocabSheet.getRange(2, 1, lastRow - 1, headerInfo.colCount).getValues();
      for (let i = 0; i < existing.length; i++) {
        const row = existing[i];
        const idStr = String(row[cols.colId] || "").trim();
        const cMatch = /^C(\d+)$/i.exec(idStr);
        if (cMatch) {
          const num = parseInt(cMatch[1], 10);
          if (num > maxCustomNum) maxCustomNum = num;
        }
        const rowWord = String(row[cols.colWord] || "").trim().toLowerCase();
        if (rowWord && rowWord === wordLower) {
          const isCustom = isCustomId_(idStr);
          const existingTier = String(row[cols.colTier] || "").trim();
          const meta = parseCustomMemo_(row[cols.colMemo]);
          return {
            ok: true,
            isNew: false,
            isCustom: isCustom,
            item: {
              id: idStr,
              word: String(row[cols.colWord] || "").trim(),
              meaning: String(row[cols.colMeaning] || "").trim(),
              pos: String(row[cols.colPos] || "기타").trim(),
              tier: isCustom ? "CUSTOM" : existingTier,
              category: String(row[cols.colCategory] || (isCustom ? "외부검색" : "")).trim(),
              isCustom: isCustom,
              ipa: meta.ipa || "",
              exampleEn: meta.exampleEn || "",
              exampleKo: meta.exampleKo || "",
              defKo: meta.defKo || ""
            }
          };
        }
      }
    }

    const nextNum = maxCustomNum + 1;
    const newId = "C" + ("0000" + nextNum).slice(-4);
    const todayKey = cellToDateKey_(new Date());
    const memoObj = {
      ipa: ipa,
      exampleEn: exampleEn,
      exampleKo: exampleKo,
      defKo: defKo
    };

    const newRow = new Array(headerInfo.colCount);
    for (let k = 0; k < newRow.length; k++) newRow[k] = "";
    newRow[cols.colId] = newId;
    newRow[cols.colGroup] = "검색";
    newRow[cols.colTier] = "CUSTOM";
    newRow[cols.colWord] = wordText;
    newRow[cols.colMeaning] = meaningKo || defKo;
    newRow[cols.colPos] = posKo;
    newRow[cols.colCategory] = "외부검색";
    newRow[cols.colLength] = wordText.length;
    newRow[cols.colFirst] = wordText.charAt(0).toLowerCase();
    newRow[cols.colVisual] = "N";
    newRow[cols.colImgFile] = "";
    newRow[cols.colImgId] = "";
    newRow[cols.colUnknown] = "Y";
    newRow[cols.colWrong] = 1;
    newRow[cols.colCorrect] = 0;
    newRow[cols.colLastRev] = "'" + todayKey;
    newRow[cols.colStatus] = "LEARNING";
    newRow[cols.colMemo] = JSON.stringify(memoObj);

    vocabSheet.appendRow(newRow);
    const appendedRow = vocabSheet.getLastRow();
    vocabSheet.getRange(appendedRow, cols.colId + 1).setNumberFormat("@");
    vocabSheet.getRange(appendedRow, cols.colLastRev + 1).setNumberFormat("@");

    return {
      ok: true,
      isNew: true,
      isCustom: true,
      item: {
        id: newId,
        word: wordText,
        meaning: meaningKo || defKo,
        pos: posKo,
        tier: "CUSTOM",
        category: "외부검색",
        isCustom: true,
        ipa: ipa,
        exampleEn: exampleEn,
        exampleKo: exampleKo,
        defKo: defKo
      }
    };
  } catch (err) {
    return { ok: false, errorCode: "SERVER_ERR", error: String(err && err.message ? err.message : err) };
  } finally {
    if (hasLock) lock.releaseLock();
  }
}

/**
 * Safely deletes a custom word row (`Cxxxx` only) from `vocab`.
 * Strictly refuses to delete any base 3,000-word row (`E`/`M` IDs).
 */
function deleteCustomWord(rawId, env) {
  const id = String(rawId || "").trim();
  if (!/^C\d+$/i.test(id)) {
    return { ok: false, errorCode: "PROTECTED_ID", error: "기본 3,000단어는 삭제할 수 없어요." };
  }

  const lock = LockService.getScriptLock();
  let hasLock = false;
  try {
    hasLock = lock.tryLock(15000);
    if (!hasLock) {
      return { ok: false, errorCode: "LOCK_TIMEOUT", error: "다른 요청이 처리 중이에요. 잠시 후 다시 시도해 주세요." };
    }

    const ss = getSpreadsheet_((typeof payload !== "undefined" && payload && payload.env) || (typeof candidate !== "undefined" && candidate && candidate.env) || (typeof env !== "undefined" ? env : undefined));
    const vocabSheet = ss.getSheetByName(VOCAB_TAB);
    if (!vocabSheet) {
      return { ok: false, errorCode: "VOCAB_TAB_MISSING", error: "vocab 시트를 찾을 수 없어요." };
    }

    const rowNum = findVocabRow_(vocabSheet, id);
    if (rowNum < 2) {
      return { ok: true, deletedId: id, alreadyMissing: true };
    }

    vocabSheet.deleteRow(rowNum);
    return { ok: true, deletedId: id };
  } catch (err) {
    return { ok: false, errorCode: "SERVER_ERR", error: String(err && err.message ? err.message : err) };
  } finally {
    if (hasLock) lock.releaseLock();
  }
}

function resetLearningState(env) {
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const ss = getSpreadsheet_(env);
    const vocab = ss.getSheetByName(VOCAB_TAB);
    if (vocab && vocab.getLastRow() >= 2) {
      const n = vocab.getLastRow() - 1;
      const vals = [];
      for (let i = 0; i < n; i++) vals.push(["N", 0, 0, "", "NEW"]);
      vocab.getRange(2, 13, n, 5).setValues(vals);
    }
    const logs = ensureTabs(env);
    if (logs.getLastRow() >= 2) logs.getRange(2, 1, logs.getLastRow() - 1, 10).clearContent();
    return { ok: true, env: normalizeEnv_(env) };
  } finally { lock.releaseLock(); }
}
function resetTodayLog(env, dateKey) {
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const logs = ensureTabs(env);
    const key = String(dateKey || cellToDateKey_(new Date())).trim();
    if (logs.getLastRow() >= 2) {
      const rows = logs.getRange(2, 1, logs.getLastRow() - 1, 10).getValues();
      const vocab = getSpreadsheet_(env).getSheetByName(VOCAB_TAB);
      for (let i = 0; i < rows.length; i++) {
        if (cellToDateKey_(rows[i][0]) === key) {
          const unknownIds = parseIdList_(rows[i][3]);
          if (vocab && vocab.getLastRow() >= 2) {
            const vrows = vocab.getRange(2, 1, vocab.getLastRow() - 1, 17).getValues();
            vrows.forEach(function(vr){
              if (cellToDateKey_(vr[15]) === key && String(vr[16]||"").toUpperCase() === "MASTERED" && unknownIds.indexOf(String(vr[0]).trim()) < 0) unknownIds.push(String(vr[0]).trim());
            });
          }
          if (vocab) unknownIds.forEach(function(id){
            const r = findVocabRow_(vocab, id);
            if (r >= 2) { vocab.getRange(r,13).setValue("Y"); vocab.getRange(r,17).setValue("UNKNOWN"); }
          });
          logs.getRange(i + 2, 1, 1, 10).clearContent();
        }
      }
    }
    return { ok: true, env: normalizeEnv_(env), dateKey: key };
  } finally { lock.releaseLock(); }
}
