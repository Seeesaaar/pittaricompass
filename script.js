"use strict";

const ROUNDS = 5;
const MIN_ANGLE = 0;
const MAX_ANGLE = 160;
const STEP = 0.5; // ボタン1回で動く角度
const HINGE = { x: 300, y: 90 };
const LEG = 260;

// 誤差が小さい順に並べる
const RANKS = [
  { rank: "S", max: 0.5,      title: "人間分度器" },
  { rank: "A", max: 2,        title: "製図の達人" },
  { rank: "B", max: 5,        title: "コンパス職人" },
  { rank: "C", max: 10,       title: "見習い製図士" },
  { rank: "D", max: Infinity, title: "まずは三角定規から" },
];

const $ = (id) => document.getElementById(id);
const board = $("board");

let angle, target, round, total, judged, finished, drag = null;
let best = loadBest();

function loadBest() {
  try {
    const v = Number(localStorage.getItem("compassBest"));
    return v > 0 ? v : 0;
  } catch { return 0; }
}
function saveBest(v) {
  try { localStorage.setItem("compassBest", String(v)); } catch { /* 保存できなくても遊べる */ }
}

const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const clamp = (v) => Math.min(MAX_ANGLE, Math.max(MIN_ANGLE, v));
const judge = (error) => RANKS.find((r) => error <= r.max);

function setAngle(value) {
  angle = Math.round(clamp(value) * 10) / 10;
  $("needleLeg").setAttribute("transform", `rotate(${angle / 2} ${HINGE.x} ${HINGE.y})`);
  $("pencilLeg").setAttribute("transform", `rotate(${-angle / 2} ${HINGE.x} ${HINGE.y})`);
}

function drawAnswer() {
  const rad = (target / 2) * Math.PI / 180;
  const dx = LEG * Math.sin(rad);
  const y = HINGE.y + LEG * Math.cos(rad);
  [["answerL", -dx], ["answerR", dx]].forEach(([id, x]) => {
    $(id).setAttribute("x2", HINGE.x + x);
    $(id).setAttribute("y2", y);
  });
  $("answer").classList.add("show");
}

function updateStatus() {
  $("round").textContent = `第 ${round} / ${ROUNDS} 問`;
  $("total").textContent = total;
  $("best").textContent = best ? `${best} 点` : "-";
}

function newRound() {
  round++;
  judged = false;
  let next;
  do { next = rand(10, 150); } while (next === target);
  target = next;
  setAngle(rand(0, 60)); // 毎回ちがう開き具合から開始
  $("target").textContent = `${target}°`;
  $("answer").classList.remove("show");
  $("result").hidden = true;
  $("openBtn").disabled = $("closeBtn").disabled = false;
  $("mainBtn").textContent = "この角度で決定！";
  updateStatus();
}

function newGame() {
  round = 0;
  total = 0;
  target = null;
  finished = false;
  newRound();
}

function showResult(rank, title, detail) {
  const el = $("rank");
  el.textContent = rank;
  el.className = `rank rank-${rank}`;
  $("title").textContent = title;
  $("detail").textContent = detail;
  $("result").hidden = false;
}

function decide() {
  judged = true;
  drag = null;
  const error = Math.round(Math.abs(angle - target) * 10) / 10;
  const score = Math.max(0, Math.round(100 - error * 5));
  total += score;
  const r = judge(error);
  drawAnswer();
  showResult(r.rank, r.title,
    `あなたの角度 ${angle.toFixed(1)}°（誤差 ${error.toFixed(1)}°）→ ${score} 点`);
  $("openBtn").disabled = $("closeBtn").disabled = true;
  $("mainBtn").textContent = round < ROUNDS ? "次の問題へ" : "総合結果を見る";
  updateStatus();
}

function finish() {
  finished = true;
  const average = total / ROUNDS;
  // 平均点を平均誤差に換算して総合ランクを決める
  const r = judge((100 - average) / 5);
  const isBest = total > best;
  if (isBest) {
    best = total;
    saveBest(best);
  }
  showResult(r.rank, `総合：${r.title}`,
    `${total} / ${ROUNDS * 100} 点${isBest ? "（自己ベスト更新！）" : ""}`);
  $("mainBtn").textContent = "もう一度あそぶ";
  updateStatus();
}

$("mainBtn").addEventListener("click", () => {
  if (finished) newGame();
  else if (!judged) decide();
  else if (round < ROUNDS) newRound();
  else finish();
});

const nudge = (delta) => { if (!judged) setAngle(angle + delta); };
$("openBtn").addEventListener("click", () => nudge(STEP));
$("closeBtn").addEventListener("click", () => nudge(-STEP));

document.addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight") { e.preventDefault(); nudge(STEP); }
  if (e.key === "ArrowLeft") { e.preventDefault(); nudge(-STEP); }
});

// ドラッグ操作（マウス・タッチ共通）
function toSvgPoint(e) {
  const p = board.createSVGPoint();
  p.x = e.clientX;
  p.y = e.clientY;
  return p.matrixTransform(board.getScreenCTM().inverse());
}
// つかんだ側を正として、真下からの角度を返す
function halfAngle(p, side) {
  return Math.atan2(side * (p.x - HINGE.x), p.y - HINGE.y) * 180 / Math.PI;
}

board.addEventListener("pointerdown", (e) => {
  if (judged) return;
  const p = toSvgPoint(e);
  const side = p.x < HINGE.x ? -1 : 1;
  // つかんだ瞬間に脚が飛ばないよう、差分を覚えておく
  drag = { side, offset: angle - 2 * halfAngle(p, side) };
  board.setPointerCapture(e.pointerId);
});
board.addEventListener("pointermove", (e) => {
  if (!drag || judged) return;
  setAngle(drag.offset + 2 * halfAngle(toSvgPoint(e), drag.side));
});
["pointerup", "pointercancel"].forEach((type) =>
  board.addEventListener(type, () => { drag = null; })
);

// 格付け表を作る
$("rankTable").innerHTML = RANKS.map((r, i) => {
  const range = r.max === Infinity ? `${RANKS[i - 1].max}°超` : `${r.max}°以内`;
  return `<tr><td class="rank-${r.rank}"><b>${r.rank}</b></td><td>${range}</td><td>${r.title}</td></tr>`;
}).join("");

newGame();
