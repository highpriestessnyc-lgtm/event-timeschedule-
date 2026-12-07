import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  SafeAreaTopScrim,
  fileToBase64,
  setFailureNoticeText,
} from "@hatch/space-sdk/client";
import { api } from "./api";
import {
BREAK_PRESETS,
GENRE_PRESETS,
RESULT_PRESETS,
ROUND_LABEL,
ROUND_ORDER,
ROUND_PRESETS,
SIMPLE_PRESETS,
actualOffsetSec,
blockDetail,
blockRunMethod,
buildDocFromPoster,
classifyPosterRow,
blockDurationSec,
blockTimekeepers,
blockTitle,
bracketKey,
bracketRounds,
buildSheet,
circleColorAt,
circleIndexFromLetter,
circleSectionsForQualifier,
circledNumber,
clockAt,
defaultDoc,
divisionsForGenre,
djForBlock,
durationOrigin,
entriesForQualifier,
entriesForTournament,
fmtDur,
fmtDurJa,
fmtStartPlus,
hasEarlierParallelRounds,
newBlock,
parseDoc,
parseEntryList,
parseShowcaseList,
linkedPickupEntries,
pickupTotal,
qualifierCalc,
qualifierSectionTimes,
showcaseActCount,
showcaseCalc,
syncPickupLinks,
tournamentCalc,
uid,
type Block,
type EventDoc,
type PosterData,
type PosterKind,
type QualifierBlock,
type QualifierSectionTime,
type RoundKey,
type ShowcaseBlock,
type ShowcasePart,
type TournamentBlock,
} from "./model";

setFailureNoticeText(
  () => "うまく保存できませんでした。通信状態を確認して、もう一度お試しください。",
);

const CIRCLE_LETTERS = ["A", "B", "C", "D"];

/** [" A ", "", "B"] -> "A・B" (display label for a name list). */
function nameListLabel(names: string[]): string {
  return names
    .map((s) => s.trim())
    .filter((s) => s)
    .join("・");
}

function toInt(v: string): number {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : 0;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

// ---------- small form controls ----------

function NumInput({
  label,
  value,
  onChange,
  min = 0,
  max = 9999,
  suffix,
  ariaLabel,
}: {
  label?: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  suffix?: string;
  ariaLabel: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      {label ? (
        <span className="text-xs font-bold text-[var(--dim)]">{label}</span>
      ) : null}
      <span className="flex items-center gap-1">
        <input
          type="number"
          inputMode="numeric"
          aria-label={ariaLabel}
          className="w-full min-w-0 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2.5 text-base font-bold text-[var(--text)] tabular-nums"
          value={Number.isFinite(value) ? value : 0}
          min={min}
          max={max}
          onFocus={(e) => e.target.select()}
          onChange={(e) => onChange(clamp(toInt(e.target.value), min, max))}
        />
        {suffix ? (
          <span className="shrink-0 text-sm text-[var(--dim)]">{suffix}</span>
        ) : null}
      </span>
    </label>
  );
}

function TextInput({
  label,
  value,
  onChange,
  placeholder,
  ariaLabel,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  ariaLabel: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      {label ? (
        <span className="text-xs font-bold text-[var(--dim)]">{label}</span>
      ) : null}
      <input
        type="text"
        aria-label={ariaLabel}
        className="w-full min-w-0 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2.5 text-base text-[var(--text)]"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

/** Tap-select from presets (chips), with a free-input fallback. */
function PresetField({
  label,
  value,
  presets,
  onChange,
  ariaLabel,
  customPlaceholder,
}: {
  label: string;
  value: string;
  presets: string[];
  onChange: (v: string) => void;
  ariaLabel: string;
  customPlaceholder?: string;
}) {
  const [customOpen, setCustomOpen] = useState(false);
  const isCustom = value !== "" && !presets.includes(value);
  const showInput = isCustom || customOpen;
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-bold text-[var(--dim)]">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {presets.map((p) => (
          <button
            key={p}
            type="button"
            aria-label={`${ariaLabel} ${p}`}
            aria-pressed={value === p}
            className={`rounded-full px-3.5 py-1.5 text-base font-bold ${
              value === p
                ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                : "border border-[var(--border)] text-[var(--text)]"
            }`}
            onClick={() => {
              setCustomOpen(false);
              onChange(value === p ? "" : p);
            }}
          >
            {p}
          </button>
        ))}
        <button
          type="button"
          aria-label={`${ariaLabel} 自由入力`}
          aria-pressed={isCustom || customOpen}
          className={`rounded-full px-3.5 py-1.5 text-base font-bold ${
            isCustom || customOpen
              ? "bg-[var(--accent)] text-[var(--accent-ink)]"
              : "border border-[var(--border)] text-[var(--text)]"
          }`}
          onClick={() => setCustomOpen(true)}
        >
          自由入力
        </button>
      </div>
      {showInput ? (
        <input
          type="text"
          aria-label={`${ariaLabel}（自由入力）`}
          className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2.5 text-base text-[var(--text)]"
          value={isCustom ? value : ""}
          placeholder={customPlaceholder ?? "自由に入力"}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : null}
    </div>
  );
}

/**
 * Popup name picker shell: the roster chips live inside this modal only,
 * so assignment fields stay compact (selected name + one button) instead
 * of listing every name on the page at all times.
 */
function NamePickerModal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="max-h-[82vh] w-full max-w-md overflow-y-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center gap-2">
          <p className="min-w-0 flex-1 text-lg font-black">{title}</p>
          <button
            type="button"
            aria-label="名前を選ぶポップアップを閉じる"
            className="shrink-0 rounded-md border border-[var(--border)] px-3 py-1.5 text-base font-bold"
            onClick={onClose}
          >
            ✕ 閉じる
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * Name field: normally shows only the selected name. Tapping 「選ぶ」
 * opens a popup with the roster chips (tap to assign) plus a free-input
 * box — the full name list is never spread across the page.
 */
function StaffNameField({
  label,
  value,
  roster,
  onChange,
  ariaLabel,
  placeholder,
}: {
  label?: string;
  value: string;
  roster: string[];
  onChange: (v: string) => void;
  ariaLabel: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      {label ? (
        <span className="text-xs font-bold text-[var(--dim)]">{label}</span>
      ) : null}
      <div className="flex items-center gap-1.5">
        <span
          className={`min-w-0 flex-1 truncate rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2.5 text-base ${
            value.trim() ? "font-bold text-[var(--text)]" : "text-[var(--dim)]"
          }`}
        >
          {value.trim() || "未選択"}
        </span>
        <button
          type="button"
          aria-label={`${ariaLabel}を選ぶ`}
          aria-haspopup="dialog"
          className="shrink-0 rounded-md bg-[var(--accent)] px-3.5 py-2.5 text-base font-black text-[var(--accent-ink)]"
          onClick={() => setOpen(true)}
        >
          選ぶ
        </button>
        {value.trim() ? (
          <button
            type="button"
            aria-label={`${ariaLabel}をクリア`}
            className="shrink-0 rounded-md border border-[var(--border)] px-2.5 py-2.5 text-base text-[var(--accent)]"
            onClick={() => onChange("")}
          >
            ✕
          </button>
        ) : null}
      </div>
      {open ? (
        <NamePickerModal
          title={label ?? ariaLabel}
          onClose={() => setOpen(false)}
        >
          {roster.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {roster.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-label={`${ariaLabel} ${name}`}
                  aria-pressed={value === name}
                  className={`rounded-full px-3.5 py-2 text-base font-bold ${
                    value === name
                      ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                      : "border border-[var(--border)] text-[var(--text)]"
                  }`}
                  onClick={() => {
                    onChange(value === name ? "" : name);
                    setOpen(false);
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm leading-relaxed text-[var(--dim)]">
              名簿に名前がまだありません。下の欄に直接入力するか、セットアップの名簿に登録してください。
            </p>
          )}
          <div className="mt-4 flex flex-col gap-1">
            <span className="text-xs font-bold text-[var(--dim)]">
              名簿にない名前は直接入力
            </span>
            <input
              type="text"
              aria-label={ariaLabel}
              className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2.5 text-base text-[var(--text)]"
              value={value}
              placeholder={placeholder ?? "名前を入力"}
              onChange={(e) => onChange(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="mt-4 w-full rounded-md bg-[var(--accent)] py-2.5 text-base font-black text-[var(--accent-ink)]"
            onClick={() => setOpen(false)}
          >
            決定
          </button>
        </NamePickerModal>
      ) : null}
    </div>
  );
}

/** Per-block timekeeper assignment (1–2 people, rotates by time slot). */
function TimekeepersField({
  title,
  roster,
  timekeepers,
  onChange,
}: {
  title: string;
  roster: string[];
  timekeepers: string[];
  onChange: (tks: string[]) => void;
}) {
  const tks = timekeepers.length > 0 ? timekeepers : [""];
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-bold text-[var(--dim)]">
        タイムキーパー（この時間帯の担当・1〜2名）
      </span>
      {tks.map((tk, i) => (
        <div key={i} className="flex items-start gap-1.5">
          <div className="min-w-0 flex-1">
            <StaffNameField
              ariaLabel={`${title}のタイムキーパー${i + 1}人目`}
              value={tk}
              roster={roster}
              placeholder="スタッフ名"
              onChange={(v) =>
                onChange(tks.map((t, ti) => (ti === i ? v : t)))
              }
            />
          </div>
          {tks.length > 1 ? (
            <button
              type="button"
              aria-label={`${title}のタイムキーパー${i + 1}人目を削除`}
              className="shrink-0 rounded-md border border-[var(--border)] px-2 text-base text-[var(--accent)]"
              onClick={() => onChange(tks.filter((_, ti) => ti !== i))}
            >
              ✕
            </button>
          ) : null}
        </div>
      ))}
      {tks.length < 2 ? (
        <button
          type="button"
          aria-label={`${title}にタイムキーパーを追加`}
          className="self-start rounded-full border border-[var(--border)] px-3.5 py-1.5 text-base font-bold text-[var(--text)]"
          onClick={() => onChange([...tks, ""])}
        >
          ＋ タイムキーパーを追加（2人目）
        </button>
      ) : null}
    </div>
  );
}

/**
 * Judge assignment: judges only, multiple selection. Only judge-roster
 * chips can be tapped (up to `max` people) — new judges are registered
 * in the judge roster section, never typed into a field. Staff names
 * never appear here. A selected name that was later removed from the
 * roster stays visible as a removable chip so no assignment is lost.
 */
function JudgeMultiField({
  label,
  values,
  roster,
  max,
  onChange,
  ariaLabel,
}: {
  label?: string;
  values: string[];
  roster: string[];
  max: number;
  onChange: (v: string[]) => void;
  ariaLabel: string;
}) {
  const selected = Array.from(
    new Set(values.map((s) => s.trim()).filter((s) => s)),
  );
  const cap = Math.max(1, max);
  const atMax = selected.length >= cap;
  const extras = selected.filter((n) => !roster.includes(n));
  const [open, setOpen] = useState(false);
  const toggle = (name: string) => {
    if (selected.includes(name)) {
      onChange(selected.filter((n) => n !== name));
    } else if (!atMax) {
      onChange([...selected, name]);
    }
  };
  const chipClass = (on: boolean, disabled: boolean) =>
    `rounded-full px-3.5 py-2 text-base font-bold ${
      on
        ? "bg-[var(--accent)] text-[var(--accent-ink)]"
        : "border border-[var(--border)] text-[var(--text)]"
    } ${disabled ? "opacity-35" : ""}`;
  return (
    <div className="flex flex-col gap-1">
      {label ? (
        <span className="text-xs font-bold text-[var(--dim)]">
          {label}（{selected.length}/{cap}名）
        </span>
      ) : null}
      <div className="flex items-center gap-1.5">
        <span
          className={`min-w-0 flex-1 truncate rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2.5 text-base ${
            selected.length > 0
              ? "font-bold text-[var(--text)]"
              : "text-[var(--dim)]"
          }`}
        >
          {selected.length > 0 ? selected.join("・") : "未選択"}
        </span>
        <button
          type="button"
          aria-label={`${ariaLabel}を選ぶ`}
          aria-haspopup="dialog"
          className="shrink-0 rounded-md bg-[var(--accent)] px-3.5 py-2.5 text-base font-black text-[var(--accent-ink)]"
          onClick={() => setOpen(true)}
        >
          選ぶ
        </button>
      </div>
      {open ? (
        <NamePickerModal
          title={label ?? ariaLabel}
          onClose={() => setOpen(false)}
        >
          {roster.length > 0 || extras.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {roster.map((name) => {
                const on = selected.includes(name);
                return (
                  <button
                    key={name}
                    type="button"
                    aria-label={`${ariaLabel} ${name}`}
                    aria-pressed={on}
                    disabled={!on && atMax}
                    className={chipClass(on, !on && atMax)}
                    onClick={() => toggle(name)}
                  >
                    {name}
                  </button>
                );
              })}
              {extras.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-label={`${ariaLabel} ${name}を取り消す`}
                  aria-pressed={true}
                  className={chipClass(true, false)}
                  onClick={() => toggle(name)}
                >
                  {name} ✕
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm leading-relaxed text-[var(--dim)]">
              ジャッジ名簿にまだ登録がありません。セットアップのジャッジ名簿に登録すると、ここでタップして選べます。
            </p>
          )}
          <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
            {selected.length}/{cap}名 選択中
            {atMax
              ? `（上限${cap}名です。上限はセットアップのジャッジ名簿で変更できます）`
              : ""}
          </p>
          <button
            type="button"
            className="mt-4 w-full rounded-md bg-[var(--accent)] py-2.5 text-base font-black text-[var(--accent-ink)]"
            onClick={() => setOpen(false)}
          >
            完了
          </button>
        </NamePickerModal>
      ) : null}
    </div>
  );
}

function MoveSecField({
  value,
  onChange,
  ariaLabel,
}: {
  value: number;
  onChange: (n: number) => void;
  ariaLabel: string;
}) {
  const chips = [30, 45, 60, 90];
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-bold text-[var(--dim)]">1ムーブの長さ</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {chips.map((s) => (
          <button
            key={s}
            type="button"
            aria-label={`${ariaLabel} ${s}秒`}
            aria-pressed={value === s}
            className={`rounded-full px-3.5 py-1.5 text-base font-bold ${
              value === s
                ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                : "border border-[var(--border)] text-[var(--text)]"
            }`}
            onClick={() => onChange(s)}
          >
            {s}秒
          </button>
        ))}
        <span className="flex items-center gap-1">
          <input
            type="number"
            inputMode="numeric"
            aria-label={`${ariaLabel}（秒数を直接入力）`}
            className="w-16 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-base font-bold text-[var(--text)] tabular-nums"
            value={value}
            min={5}
            max={600}
            onFocus={(e) => e.target.select()}
            onChange={(e) => onChange(clamp(toInt(e.target.value), 0, 600))}
          />
          <span className="text-sm text-[var(--dim)]">秒</span>
        </span>
      </div>
    </div>
  );
}

function OverrideControl({
  block,
  computedSec,
  onChange,
}: {
  block: QualifierBlock | TournamentBlock | ShowcaseBlock;
  computedSec: number;
  onChange: (b: QualifierBlock | TournamentBlock | ShowcaseBlock) => void;
}) {
  if (block.overrideSec == null) {
    return (
      <div className="flex items-center gap-2">
        <p className="text-sm text-[var(--dim)]">
          所要は自動計算（{fmtDurJa(computedSec)}）
        </p>
        <button
          type="button"
          className="shrink-0 rounded-md border border-[var(--border)] px-2 py-1 text-sm font-bold text-[var(--text)]"
          aria-label={`${blockTitle(block)}の所要時間を手動で直す`}
          onClick={() => onChange({ ...block, overrideSec: computedSec })}
        >
          手動で直す
        </button>
      </div>
    );
  }
  const ov = block.overrideSec;
  return (
    <div className="flex flex-wrap items-end gap-2">
      <NumInput
        label="所要（分）"
        ariaLabel={`${blockTitle(block)}の所要・分`}
        value={Math.floor(ov / 60)}
        max={600}
        onChange={(m) => onChange({ ...block, overrideSec: m * 60 + (ov % 60) })}
      />
      <NumInput
        label="所要（秒）"
        ariaLabel={`${blockTitle(block)}の所要・秒`}
        value={ov % 60}
        max={59}
        onChange={(s) =>
          onChange({ ...block, overrideSec: Math.floor(ov / 60) * 60 + s })
        }
      />
      <button
        type="button"
        className="rounded-md border border-[var(--border)] px-2 py-1 text-sm font-bold text-[var(--text)]"
        aria-label={`${blockTitle(block)}の所要を自動計算に戻す`}
        onClick={() => onChange({ ...block, overrideSec: null })}
      >
        自動計算に戻す
      </button>
    </div>
  );
}

// ---------- block editors ----------

function QualifierEditor({
  block,
  sectionTimes,
  circleCount,
  genreOptions,
  divisionOptions,
  linkedEntries,
  judgeRoster,
  judgeMax,
  onChange,
}: {
  block: QualifierBlock;
  // 部門セクションごとの所要計算（エントリーリストがある場合のみ非空）。
  sectionTimes: QualifierSectionTime[];
  circleCount: number;
  genreOptions: string[];
  divisionOptions: string[];
  // 前の予選の PICK UP から自動で決まっている場合のエントリー人数。
  linkedEntries: number | null;
  judgeRoster: string[];
  judgeMax: number;
  onChange: (b: QualifierBlock) => void;
}) {
  const calc = qualifierCalc(block);
  // 部門セクションがある場合のブロック所要（一番長い部門）。
  const sectionSec = sectionTimes.reduce((a, s) => Math.max(a, s.sec), 0);
  const breakdown =
    calc.bigCircles === 0
      ? `${calc.perCircleMax}人 × ${calc.totalCircles}サークル`
      : calc.perCircleMin === 0
        ? `${calc.perCircleMax}人 × ${calc.bigCircles}サークル`
        : `${calc.perCircleMax}人 × ${calc.bigCircles} ・ ${calc.perCircleMin}人 × ${calc.smallCircles}`;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <PresetField
          label="ラウンド"
          ariaLabel="予選ラウンド"
          value={block.round}
          presets={ROUND_PRESETS}
          onChange={(v) => onChange({ ...block, round: v })}
        />
        <PresetField
          label="ジャンル"
          ariaLabel="予選のジャンル"
          value={block.genre}
          presets={genreOptions}
          customPlaceholder="例：WAACK"
          onChange={(v) => onChange({ ...block, genre: v })}
        />
      </div>
      <PresetField
        label="部門"
        ariaLabel="予選の部門"
        value={block.division}
        presets={divisionOptions}
        customPlaceholder="例：U-12"
        onChange={(v) => onChange({ ...block, division: v })}
      />
      <div className="grid grid-cols-3 gap-2">
        {linkedEntries !== null ? (
          <div className="flex flex-col gap-1">
            <span className="text-xs font-bold text-[var(--dim)]">
              エントリー人数
            </span>
            <p className="rounded-md border border-[var(--accent)] bg-[var(--bg)] px-2.5 py-2 text-base font-black tabular-nums">
              {linkedEntries}
              <span className="ml-1 text-sm font-bold">人</span>
            </p>
            <span className="text-[11px] font-bold leading-tight text-[var(--accent)]">
              {block.round.trim() === "三次予選"
                ? "二次予選（同ジャンル・同部門）のPICK UPから自動"
                : "一次予選（同ジャンル・同部門）のPICK UPから自動"}
            </span>
          </div>
        ) : (
          <NumInput
            label="エントリー人数"
            ariaLabel="エントリー人数"
            value={block.entries}
            max={2000}
            suffix="人"
            onChange={(n) => onChange({ ...block, entries: n })}
          />
        )}
        <NumInput
          label="サークル数（総数）"
          ariaLabel="サークルの総数"
          value={block.totalCircles}
          min={1}
          max={100}
          suffix="箇所"
          onChange={(n) => onChange({ ...block, totalCircles: n })}
        />
        <NumInput
          label="同時サークル数"
          ariaLabel="同時に回すサークル数"
          value={block.simultaneous}
          min={1}
          max={Math.max(1, circleCount)}
          suffix="箇所"
          onChange={(n) => onChange({ ...block, simultaneous: n })}
        />
      </div>
      <MoveSecField
        value={block.moveSec}
        ariaLabel="予選の1ムーブ"
        onChange={(n) => onChange({ ...block, moveSec: n })}
      />
      <div className="rounded-md bg-[var(--bg)] px-3 py-2 text-sm leading-relaxed">
        {sectionTimes.length > 0 ? (
          <>
            <p>
              部門ごとに計算し、同時進行なので一番長い部門に合わせます：
              ブロック所要{" "}
              <span className="font-bold text-[var(--amber)]">
                約{fmtDurJa(sectionSec)}
              </span>
            </p>
            {sectionTimes.map((s) => (
              <p key={s.key} className="mt-0.5">
                {s.label || "部門未設定"}：{s.people}人 ÷ {s.circles}
                サークル ＝ 最大{s.perCircleMax}人 → 約{fmtDurJa(s.sec)}
              </p>
            ))}
          </>
        ) : calc.perCircleMax === 0 ? (
          <span className="text-[var(--dim)]">
            エントリー人数とサークル数を入れると、1サークルあたりの人数と目安時間を自動計算します。
          </span>
        ) : (
          <>
            {block.entries}人 ÷ {calc.totalCircles}サークル ＝ 1サークル最大{" "}
            <span className="font-bold">{calc.perCircleMax}人</span>（
            {breakdown}）／ {calc.waves}回転 ／ 1サークル約
            {fmtDurJa(calc.perCircleSec)} ／ 目安{" "}
            <span className="font-bold text-[var(--amber)]">
              {fmtDurJa(calc.lowSec)}〜{fmtDurJa(calc.highSec)}
            </span>
          </>
        )}
      </div>
      {sectionTimes.length > 0 ? (
        <div className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5">
          <p className="text-sm font-black">部門ごとのサークル数</p>
          <p className="mt-0.5 text-xs leading-relaxed text-[var(--dim)]">
            部門ごとに使うサークル数を決めます（例：リトルキッズ1・キッズ2・一般1＝合計4サークル同時進行）。所要時間は部門ごとに「人数÷サークル数→最大人数×1ムーブ秒数」で計算し、そのままタイムスケジュールに反映されます。未設定の部門は名簿の実際のサークル分けから計算します。
          </p>
          <div className="mt-2 flex flex-col gap-2.5">
            {sectionTimes.map((s) => (
              <div key={s.key} className="flex flex-wrap items-end gap-2">
                <div className="min-w-44 flex-1 pb-0.5">
                  <p className="text-sm font-bold">
                    {s.label || "部門未設定"}
                  </p>
                  <p className="text-xs leading-relaxed text-[var(--dim)]">
                    {s.people}人・最大{s.perCircleMax}人/サークル・約
                    {fmtDurJa(s.sec)}
                    {s.configuredCircles === null
                      ? "（名簿のサークル分けから計算中）"
                      : ""}
                  </p>
                </div>
                <NumInput
                  label="サークル数"
                  ariaLabel={`${s.label || "部門未設定"}のサークル数`}
                  value={s.configuredCircles ?? s.circles}
                  min={1}
                  max={26}
                  suffix="箇所"
                  onChange={(n) =>
                    onChange({
                      ...block,
                      divisionCircles: {
                        ...block.divisionCircles,
                        [s.key]: n,
                      },
                    })
                  }
                />
              </div>
            ))}
          </div>
        </div>
      ) : null}
      <div className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5">
        <JudgeMultiField
          label="ジャッジ（このブロック）"
          ariaLabel={`${blockTitle(block)}のジャッジ`}
          values={block.judges}
          roster={judgeRoster}
          max={judgeMax}
          onChange={(v) => onChange({ ...block, judges: v })}
        />
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">
          ジャッジはサークル固定ではなく、このブロックでその都度決めます。候補はジャッジ名簿の人だけです。
        </p>
      </div>
      <div className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5">
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-40 shrink-0">
            <NumInput
              label="PICK UP（1サークルあたり）"
              ariaLabel="PICK UP人数（1サークルあたり）"
              value={block.pickupPerCircle}
              max={100}
              suffix="人"
              onChange={(n) => onChange({ ...block, pickupPerCircle: n })}
            />
          </div>
          <p className="min-w-40 flex-1 pb-1 text-sm leading-relaxed">
            {block.pickupPerCircle > 0 ? (
              <>
                合計{" "}
                <span className="font-black">{pickupTotal(block)}人</span>（
                {block.pickupPerCircle}人 × {Math.max(0, block.totalCircles)}
                サークル）が、同じジャンル・同じ部門の次の予選（
                {block.round.trim() === "一次予選"
                  ? "二次予選"
                  : block.round.trim() === "二次予選"
                    ? "三次予選"
                    : "次ラウンド"}
                ）のエントリー人数に自動でなります。ジャンルや部門が違う予選には反映されません。
              </>
            ) : (
              <span className="text-[var(--dim)]">
                何人上げるか決まればここに入力。合計が、同じジャンル・同じ部門の次の予選の人数にだけ自動で反映されます（0＝未設定）。
              </span>
            )}
          </p>
        </div>
      </div>
      <OverrideControl
        block={block}
        computedSec={sectionTimes.length > 0 ? sectionSec : calc.lowSec}
        onChange={(b) => onChange(b as QualifierBlock)}
      />
    </div>
  );
}

type BracketPart = "a" | "b" | "w";
const BRACKET_PART_LABEL: Record<BracketPart, string> = {
  a: "対戦者1",
  b: "対戦者2",
  w: "勝者",
};

/**
 * Tournament bracket (paper-styled so screen and print match).
 * When editable, tapping a name cell opens a chip picker fed by the
 * imported entry list (`candidates`); picking a winner also writes it
 * into the next round's card, so every view shares one bracket.
 */
function BracketView({
  block,
  editable,
  candidates,
  onChange,
}: {
  block: TournamentBlock;
  editable?: boolean;
  candidates?: string[];
  onChange?: (b: TournamentBlock) => void;
}) {
  const rounds = bracketRounds(block);
  const title = blockTitle(block);
  const [active, setActive] = useState<{
    round: string;
    ri: number;
    i: number;
    part: BracketPart;
  } | null>(null);
  const get = (round: string, i: number, part: BracketPart): string =>
    block.bracket[bracketKey(round, i, part)] ?? "";
  const prevWinner = (ri: number, i: number, side: 0 | 1): string => {
    if (ri === 0) return "";
    const prev = rounds[ri - 1];
    if (!prev) return "";
    return get(prev.round, i * 2 + side, "w");
  };
  // What a cell shows: its own value, or (for a/b) the winner carried
  // over from the previous round's matching match.
  const shown = (round: string, ri: number, i: number, part: BracketPart): string => {
    const v = get(round, i, part);
    if (v) return v;
    if (part === "a") return prevWinner(ri, i, 0);
    if (part === "b") return prevWinner(ri, i, 1);
    return "";
  };
  const set = (round: string, ri: number, i: number, part: BracketPart, v: string) => {
    if (!onChange) return;
    const bracket = { ...block.bracket, [bracketKey(round, i, part)]: v };
    if (part === "w") {
      // 勝者は次ラウンドの対戦カードへ自動で引き継ぐ。次ラウンドの欄が
      // 空か、前の勝者のままのときだけ上書きする（手で変えた欄は触らない）。
      const next = rounds[ri + 1];
      if (next) {
        const ni = Math.floor(i / 2);
        const npart: BracketPart = i % 2 === 0 ? "a" : "b";
        const nkey = bracketKey(next.round, ni, npart);
        const cur = bracket[nkey] ?? "";
        if (cur === "" || cur === get(round, i, "w")) {
          bracket[nkey] = v;
        }
      }
    }
    onChange({ ...block, bracket });
  };
  const isActive = (round: string, i: number, part: BracketPart): boolean =>
    active?.round === round && active.i === i && active.part === part;
  const line = (
    round: string,
    ri: number,
    i: number,
    part: BracketPart,
  ) => {
    const value = get(round, i, part);
    const label = BRACKET_PART_LABEL[part];
    if (editable) {
      return (
        <input
          type="text"
          aria-label={`${title} ${ROUND_LABEL[round]} 第${i + 1}試合 ${label}`}
          className={`w-full border-b border-[var(--paper-border)] px-0.5 py-0.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-dim)] ${
            isActive(round, i, part) ? "bg-[#fdf3d7]" : "bg-transparent"
          } ${part === "w" ? "font-black" : ""}`}
          value={value}
          placeholder={
            part === "w"
              ? "勝者"
              : prevWinner(ri, i, part === "a" ? 0 : 1) || label
          }
          onFocus={() => setActive({ round, ri, i, part })}
          onChange={(e) => set(round, ri, i, part, e.target.value)}
        />
      );
    }
    const display = shown(round, ri, i, part);
    return (
      <p
        className={`flex min-h-[1.55rem] items-end border-b border-[var(--paper-border)] px-0.5 text-sm ${
          part === "w" ? "font-black" : ""
        }`}
      >
        {part === "w" && display ? `勝者：${display}` : display}
      </p>
    );
  };
  // Chips offered for the active cell: for the winner cell, the match's
  // two participants; otherwise the imported entry names.
  const activeChips: string[] = (() => {
    if (!active) return [];
    if (active.part === "w") {
      const pair = [
        shown(active.round, active.ri, active.i, "a"),
        shown(active.round, active.ri, active.i, "b"),
      ].filter((s) => s.trim());
      const dedup = Array.from(new Set(pair));
      return dedup.length > 0 ? dedup : (candidates ?? []);
    }
    return candidates ?? [];
  })();
  const activeValue = active
    ? get(active.round, active.i, active.part)
    : "";
  // 山形（ピラミッド型）：一番下に初戦を並べ、勝者が上へ登り、
  // 頂点が決勝・優勝になる。表示は決勝→初戦の順に積む。
  const displayRounds = rounds.map((r, ri) => ({ ...r, ri })).reverse();
  const finalRound = rounds[rounds.length - 1];
  const champion = finalRound
    ? shown(finalRound.round, rounds.length - 1, 0, "w")
    : "";
  const baseMatches = rounds[0]?.matches ?? 1;
  const unitRem = baseMatches >= 8 ? 8 : baseMatches >= 4 ? 10 : 12;
  return (
    <div className="rounded-sm bg-[var(--paper)] p-3 text-[var(--ink)] [color-scheme:light]">
      <div className="mx-auto max-w-60 rounded-md border-2 border-[#c9a227] bg-[#fdf3d7] px-3 py-2 text-center [print-color-adjust:exact]">
        <p className="text-[11px] font-black tracking-[0.3em] text-[#8a6d1a]">
          優勝
        </p>
        <p className="truncate text-lg font-black">{champion || "—"}</p>
      </div>
      <div
        className="mx-auto h-3 w-0.5 bg-[var(--ink-dim)]"
        aria-hidden="true"
      />
      <div className="overflow-x-auto pb-1 print:overflow-visible">
        <div style={{ minWidth: `${baseMatches * unitRem}rem` }}>
          {displayRounds.map(({ round, matches, ri }) => (
            <div key={round} className="mb-1">
              <p
                className="pb-1 text-center text-sm font-black [print-color-adjust:exact]"
                style={{ borderBottom: `3px solid ${roundPalette(round).band}` }}
              >
                {ROUND_LABEL[round]}
                {ri === 0 && rounds.length > 1 ? (
                  <span className="ml-1 text-xs font-bold text-[var(--ink-dim)]">
                    （初戦）
                  </span>
                ) : null}
                <span className="ml-1 text-xs font-bold text-[var(--ink-dim)]">
                  {matches}試合
                </span>
              </p>
              <div className="flex">
                {Array.from({ length: matches }, (_, i) => (
                  <div key={i} className="min-w-0 flex-1 px-1">
                    {ri < rounds.length - 1 ? (
                      <div
                        className="mx-auto h-3 w-0.5 bg-[var(--ink-dim)]"
                        aria-hidden="true"
                      />
                    ) : null}
                    <div className="mx-auto max-w-44 rounded border border-[var(--paper-border)] bg-[var(--paper)] p-1.5 shadow-sm">
                      <p className="mb-0.5 text-[10px] font-bold text-[var(--ink-dim)]">
                        第{i + 1}試合
                      </p>
                      {line(round, ri, i, "a")}
                      {line(round, ri, i, "b")}
                      <div className="mt-1 border-t border-dashed border-[var(--paper-border)] pt-0.5">
                        {line(round, ri, i, "w")}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      {editable && active ? (
        <div className="mt-2 border-t border-[var(--paper-border)] pt-2">
          <p className="mb-1.5 text-xs font-bold text-[var(--ink-dim)]">
            {ROUND_LABEL[active.round]} 第{active.i + 1}試合・
            {BRACKET_PART_LABEL[active.part]}に入れる名前をタップ
            {active.part === "w" ? "（勝者は次ラウンドに自動で入ります）" : ""}
          </p>
          {activeChips.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {activeChips.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-label={`${title} ${ROUND_LABEL[active.round]} 第${active.i + 1}試合 ${BRACKET_PART_LABEL[active.part]}に ${name} を入れる`}
                  aria-pressed={activeValue === name}
                  className={`rounded-full px-3.5 py-1.5 text-base font-bold ${
                    activeValue === name
                      ? "bg-[var(--ink)] text-[var(--paper)]"
                      : "border border-[var(--ink-dim)] text-[var(--ink)]"
                  }`}
                  onClick={() =>
                    set(active.round, active.ri, active.i, active.part, name)
                  }
                >
                  {name}
                </button>
              ))}
              {activeValue ? (
                <button
                  type="button"
                  aria-label={`${title} ${ROUND_LABEL[active.round]} 第${active.i + 1}試合 ${BRACKET_PART_LABEL[active.part]}をクリア`}
                  className="rounded-full border border-dashed border-[var(--ink-dim)] px-3.5 py-1.5 text-base font-bold text-[var(--ink-dim)]"
                  onClick={() =>
                    set(active.round, active.ri, active.i, active.part, "")
                  }
                >
                  クリア
                </button>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-[var(--ink-dim)]">
              {active.part === "w"
                ? "先に対戦者1・対戦者2を入れると、ここに勝者の候補が出ます。"
                : "エントリーリストを読み込むと、ここに名前チップが出ます（欄への自由入力もできます）。"}
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}

function TournamentEditor({
  block,
  circleCount,
  genreOptions,
  divisionOptions,
  judgeRoster,
  judgeMax,
  entryNames,
  onChange,
}: {
  block: TournamentBlock;
  circleCount: number;
  genreOptions: string[];
  divisionOptions: string[];
  judgeRoster: string[];
  judgeMax: number;
  entryNames: string[];
  onChange: (b: TournamentBlock) => void;
}) {
  const calc = tournamentCalc(block);
  const [showBracket, setShowBracket] = useState(false);
  const fromIdx = Math.max(0, ROUND_ORDER.indexOf(block.fromRound));
  const singleOptions = ROUND_ORDER.slice(fromIdx);
  const hasParallel = calc.rounds.some((r) => r.parallel);
  const showEarlyPanel = hasEarlierParallelRounds(block);
  const parallelLabels = calc.rounds
    .filter((r) => r.parallel)
    .map((r) => ROUND_LABEL[r.round])
    .join("・");
  const singleRounds = calc.rounds.filter((r) => !r.parallel);
  const singleStartLabel =
    singleRounds.length > 0
      ? (ROUND_LABEL[singleRounds[0]?.round ?? "FINAL"] ?? "")
      : "";
  // ジャッジは固定の会場割り当てから引き継がず、このブロックで
  // その都度チップで決める（下のジャッジ欄が正）。
  const setSingleFrom = (v: RoundKey | "NONE") => {
    onChange({ ...block, singleFromRound: v });
  };
  const setFromRound = (r: RoundKey) => {
    const nb: TournamentBlock = { ...block, fromRound: r };
    if (
      nb.singleFromRound !== "NONE" &&
      ROUND_ORDER.indexOf(nb.singleFromRound) < ROUND_ORDER.indexOf(r)
    ) {
      nb.singleFromRound = r;
    }
    onChange(nb);
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <PresetField
          label="ジャンル"
          ariaLabel="トーナメントのジャンル"
          value={block.genre}
          presets={genreOptions}
          customPlaceholder="例：WAACK"
          onChange={(v) => onChange({ ...block, genre: v })}
        />
        <PresetField
          label="部門"
          ariaLabel="トーナメントの部門"
          value={block.division}
          presets={divisionOptions}
          customPlaceholder="例：U-12"
          onChange={(v) => onChange({ ...block, division: v })}
        />
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-xs font-bold text-[var(--dim)]">
          1on1を始めるラウンド（ここから決勝まで）
        </span>
        <div className="flex flex-wrap gap-1.5">
          {ROUND_ORDER.map((r) => (
            <button
              key={r}
              type="button"
              aria-label={`開始ラウンド ${r === "FINAL" ? "決勝のみ" : r}`}
              aria-pressed={block.fromRound === r}
              className={`rounded-full px-3.5 py-1.5 text-base font-bold ${
                block.fromRound === r
                  ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                  : "border border-[var(--border)] text-[var(--text)]"
              }`}
              onClick={() => setFromRound(r as RoundKey)}
            >
              {r === "FINAL" ? "決勝のみ" : `${r}から`}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-xs font-bold text-[var(--dim)]">
          1サークル（全ジャッジ注目）でやる開始ラウンド
        </span>
        <div className="flex flex-wrap gap-1.5">
          {singleOptions.map((r) => (
            <button
              key={r}
              type="button"
              aria-label={`1サークル開始ラウンド ${ROUND_LABEL[r]}`}
              aria-pressed={block.singleFromRound === r}
              className={`rounded-full px-3.5 py-1.5 text-base font-bold ${
                block.singleFromRound === r
                  ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                  : "border border-[var(--border)] text-[var(--text)]"
              }`}
              onClick={() => setSingleFrom(r as RoundKey)}
            >
              {r === block.fromRound
                ? `最初から1サークル`
                : `${ROUND_LABEL[r]}から1サークル`}
            </button>
          ))}
          <button
            type="button"
            aria-label="1サークル開始ラウンド なし（最後まで同時進行）"
            aria-pressed={block.singleFromRound === "NONE"}
            className={`rounded-full px-3.5 py-1.5 text-base font-bold ${
              block.singleFromRound === "NONE"
                ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                : "border border-[var(--border)] text-[var(--text)]"
            }`}
            onClick={() => setSingleFrom("NONE")}
          >
            最後まで同時進行
          </button>
        </div>
        {hasParallel && block.singleFromRound !== "NONE" ? (
          <p className="text-xs text-[var(--dim)]">
            {parallelLabels}は{block.circlesUsed}サークル同時進行、それ以降は1サークルで全ジャッジが注目します。
          </p>
        ) : null}
      </div>
      {showEarlyPanel ? (
        <div className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-2.5">
          <p className="mb-2 text-sm font-bold">
            {parallelLabels}（同時進行）のサークル別ジャッジ
          </p>
          <div className="flex flex-col gap-2">
            {[0, 1, 2, 3]
              .slice(0, Math.max(1, Math.min(4, block.circlesUsed)))
              .map((i) => {
                const color = circleColorAt(i);
                return (
                  <div key={i} className="flex items-start gap-2">
                    <span
                      className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-black [print-color-adjust:exact]"
                      style={{ backgroundColor: color.bg, color: color.ink }}
                    >
                      {CIRCLE_LETTERS[i]}
                    </span>
                    <div className="min-w-0 flex-1">
                      <JudgeMultiField
                        ariaLabel={`${blockTitle(block)} 同時進行サークル${CIRCLE_LETTERS[i]}のジャッジ`}
                        values={block.earlyCircleJudges[i] ?? []}
                        roster={judgeRoster}
                        max={judgeMax}
                        onChange={(v) =>
                          onChange({
                            ...block,
                            earlyCircleJudges: block.earlyCircleJudges.map(
                              (list, ji) => (ji === i ? v : list),
                            ),
                          })
                        }
                      />
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      ) : null}
      {block.singleFromRound !== "NONE" ? (
        <div className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-2.5">
          <p className="mb-2 text-sm font-bold">
            1サークル（{singleStartLabel}〜決勝）のジャッジ
          </p>
          <JudgeMultiField
            ariaLabel={`${blockTitle(block)} 1サークルのジャッジ`}
            values={block.singleJudges}
            roster={judgeRoster}
            max={judgeMax}
            onChange={(v) => onChange({ ...block, singleJudges: v })}
          />
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        {hasParallel ? (
          <NumInput
            label="同時サークル数"
            ariaLabel="トーナメントの同時サークル数"
            value={block.circlesUsed}
            min={1}
            max={Math.max(1, circleCount)}
            suffix="箇所"
            onChange={(n) => onChange({ ...block, circlesUsed: n })}
          />
        ) : null}
        <NumInput
          label="1人のムーブ数"
          ariaLabel="1人あたりのムーブ数"
          value={block.moves}
          min={1}
          max={5}
          suffix="ムーブ"
          onChange={(n) => onChange({ ...block, moves: n })}
        />
      </div>
      <MoveSecField
        value={block.moveSec}
        ariaLabel="トーナメントの1ムーブ"
        onChange={(n) => onChange({ ...block, moveSec: n })}
      />
      <div className="rounded-md bg-[var(--bg)] px-3 py-2 text-sm leading-relaxed">
        1試合 約{fmtDurJa(calc.matchSec)}（2人×{block.moves}ムーブ）／{" "}
        {calc.rounds
          .map(
            (r) =>
              `${ROUND_LABEL[r.round]} ${r.matches}試合 ${fmtDurJa(r.sec)}${r.parallel ? "（同時）" : ""}`,
          )
          .join(" ・ ")}
      </div>
      <OverrideControl
        block={block}
        computedSec={calc.totalSec}
        onChange={(b) => onChange(b as TournamentBlock)}
      />
      <button
        type="button"
        aria-label={`${blockTitle(block)}のトーナメント表を${showBracket ? "閉じる" : "見る"}`}
        aria-expanded={showBracket}
        className="w-full rounded-[var(--radius)] border border-[var(--border)] py-2.5 text-sm font-black"
        onClick={() => setShowBracket((v) => !v)}
      >
        {showBracket ? "トーナメント表を閉じる" : "トーナメント表を見る"}
      </button>
      {showBracket ? (
        <BracketView
          block={block}
          editable
          candidates={entryNames}
          onChange={onChange}
        />
      ) : null}
    </div>
  );
}

function ShowcaseEditor({
  block,
  genreOptions,
  divisionOptions,
  onChange,
}: {
  block: ShowcaseBlock;
  genreOptions: string[];
  divisionOptions: string[];
  onChange: (b: ShowcaseBlock) => void;
}) {
  const calc = showcaseCalc(block);
  const actCount = showcaseActCount(block);
  // 出演順リスト（貼り付け／写真）の読み取りプレビュー。確定するまで
  // ブロックには入らない。
  const [importText, setImportText] = useState("");
  const [preview, setPreview] = useState<
    { title: string; acts: string[] }[] | null
  >(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [importNote, setImportNote] = useState("");
  const applyPreview = () => {
    if (!preview) return;
    const newParts: ShowcasePart[] = preview.map((p) => ({
      id: uid(),
      title: p.title,
      acts: p.acts.map((name) => ({ id: uid(), name })),
    }));
    onChange({ ...block, parts: [...block.parts, ...newParts] });
    setPreview(null);
    setImportText("");
    setImportNote(
      `${newParts.reduce((a, p) => a + p.acts.length, 0)}演目を取り込みました。`,
    );
  };
  const onShowcasePhoto = async (f: File) => {
    setImportNote("");
    if (f.type !== "image/jpeg" && f.type !== "image/png") {
      setImportNote("写真はJPEGまたはPNG形式のものを使ってください。");
      return;
    }
    setPhotoBusy(true);
    try {
      const { dataBase64, mimeType } = await fileToBase64(f);
      const res = await api.readShowcasePhoto({ dataBase64, mimeType });
      const cleaned = res.parts
        .map((p) => ({
          title: p.title.trim(),
          acts: p.acts.map((a) => a.trim()).filter((a) => a),
        }))
        .filter((p) => p.acts.length > 0);
      if (cleaned.length === 0) {
        setImportNote(
          "写真から演目を読み取れませんでした。出演順がはっきり写った写真で試してください。",
        );
        setPreview(null);
      } else {
        setPreview(cleaned);
      }
    } catch {
      setImportNote(
        "写真の読み取りに失敗しました。通信状態を確認して、もう一度お試しください。",
      );
    } finally {
      setPhotoBusy(false);
    }
  };
  const setPart = (pi: number, part: ShowcasePart) =>
    onChange({
      ...block,
      parts: block.parts.map((p, i) => (i === pi ? part : p)),
    });
  return (
    <div className="flex flex-col gap-3">
      <TextInput
        label="タイトル"
        ariaLabel="ショーケースのタイトル"
        value={block.title}
        placeholder="ショーケース"
        onChange={(v) => onChange({ ...block, title: v })}
      />
      <div className="grid grid-cols-2 gap-2">
        <PresetField
          label="ジャンル（任意）"
          ariaLabel="ショーケースのジャンル"
          value={block.genre}
          presets={genreOptions}
          customPlaceholder="例：WAACK"
          onChange={(v) => onChange({ ...block, genre: v })}
        />
        <PresetField
          label="部門（任意）"
          ariaLabel="ショーケースの部門"
          value={block.division}
          presets={divisionOptions}
          customPlaceholder="例：U-12"
          onChange={(v) => onChange({ ...block, division: v })}
        />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {actCount > 0 ? (
          <div className="flex flex-col gap-1">
            <span className="text-xs font-bold text-[var(--dim)]">
              演目数（自動）
            </span>
            <p className="rounded-md border border-[var(--accent)] bg-[var(--bg)] px-2.5 py-2 text-base font-black tabular-nums">
              {actCount}
              <span className="ml-1 text-sm font-bold">演目</span>
            </p>
            <span className="text-[11px] font-bold leading-tight text-[var(--accent)]">
              下の部・演目から自動
            </span>
          </div>
        ) : (
          <NumInput
            label="チーム数"
            ariaLabel="ショーケースのチーム数"
            value={block.teams}
            max={100}
            suffix="組"
            onChange={(n) => onChange({ ...block, teams: n })}
          />
        )}
        <NumInput
          label="1チーム（分）"
          ariaLabel="1チームの演技時間・分"
          value={block.teamMin}
          max={60}
          suffix="分"
          onChange={(n) => onChange({ ...block, teamMin: n })}
        />
        <NumInput
          label="1チーム（秒）"
          ariaLabel="1チームの演技時間・秒"
          value={block.teamSec}
          max={59}
          suffix="秒"
          onChange={(n) => onChange({ ...block, teamSec: n })}
        />
      </div>
      <NumInput
        label="チーム間の入れ替え時間"
        ariaLabel="ショーケースの入れ替え時間・分"
        value={block.changeoverMin}
        max={30}
        suffix="分"
        onChange={(n) => onChange({ ...block, changeoverMin: n })}
      />
      <div className="rounded-md bg-[var(--bg)] px-3 py-2 text-sm">
        {calc.teams === 0 ? (
          <span className="text-[var(--dim)]">
            チーム数か、下の部・演目を入れると合計時間を自動計算します。
          </span>
        ) : (
          <>
            合計 <span className="font-bold">{fmtDurJa(calc.totalSec)}</span>
            （演技 {fmtDurJa(calc.perfSec)} × {calc.teams}組 ＋ 入れ替え{" "}
            {Math.max(0, calc.teams - 1)}回 × {block.changeoverMin}分）
          </>
        )}
      </div>
      <OverrideControl
        block={block}
        computedSec={calc.totalSec}
        onChange={(b) => onChange(b as ShowcaseBlock)}
      />

      {/* 部と演目（出演順）。番号は自動で振られる。 */}
      <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-3">
        <p className="text-base font-black">部と演目（出演順）</p>
        {block.parts.map((part, pi) => (
          <div
            key={part.id}
            className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-2.5"
          >
            <div className="mb-2 flex items-center gap-2">
              <input
                aria-label={`部の名前 ${pi + 1}`}
                className="min-w-0 flex-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-base font-black"
                value={part.title}
                placeholder={`第${pi + 1}部`}
                onChange={(e) => setPart(pi, { ...part, title: e.target.value })}
              />
              <button
                type="button"
                aria-label={`部「${part.title || `第${pi + 1}部`}」を削除`}
                className="rounded-md border border-[var(--border)] px-2.5 py-2 text-sm font-bold text-[var(--accent)]"
                onClick={() =>
                  onChange({
                    ...block,
                    parts: block.parts.filter((_, i) => i !== pi),
                  })
                }
              >
                ✕
              </button>
            </div>
            {part.acts.map((act, ai) => (
              <div key={act.id} className="mb-1.5 flex items-center gap-1.5">
                <span className="w-6 shrink-0 text-center text-base font-black">
                  {circledNumber(ai + 1)}
                </span>
                <input
                  aria-label={`${part.title || `第${pi + 1}部`} 演目${ai + 1}`}
                  className="min-w-0 flex-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-base"
                  value={act.name}
                  placeholder="演目名"
                  onChange={(e) =>
                    setPart(pi, {
                      ...part,
                      acts: part.acts.map((a, i) =>
                        i === ai ? { ...a, name: e.target.value } : a,
                      ),
                    })
                  }
                />
                <button
                  type="button"
                  aria-label={`演目「${act.name}」を上へ移動`}
                  disabled={ai === 0}
                  className="rounded-md border border-[var(--border)] px-2 py-1.5 text-sm disabled:opacity-30"
                  onClick={() => {
                    const acts = [...part.acts];
                    const prev = acts[ai - 1];
                    const cur = acts[ai];
                    if (!prev || !cur) return;
                    acts[ai - 1] = cur;
                    acts[ai] = prev;
                    setPart(pi, { ...part, acts });
                  }}
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`演目「${act.name}」を下へ移動`}
                  disabled={ai === part.acts.length - 1}
                  className="rounded-md border border-[var(--border)] px-2 py-1.5 text-sm disabled:opacity-30"
                  onClick={() => {
                    const acts = [...part.acts];
                    const next = acts[ai + 1];
                    const cur = acts[ai];
                    if (!next || !cur) return;
                    acts[ai + 1] = cur;
                    acts[ai] = next;
                    setPart(pi, { ...part, acts });
                  }}
                >
                  ↓
                </button>
                <button
                  type="button"
                  aria-label={`演目「${act.name}」を削除`}
                  className="rounded-md border border-[var(--border)] px-2 py-1.5 text-sm font-bold text-[var(--accent)]"
                  onClick={() =>
                    setPart(pi, {
                      ...part,
                      acts: part.acts.filter((_, i) => i !== ai),
                    })
                  }
                >
                  ✕
                </button>
              </div>
            ))}
            <button
              type="button"
              className="mt-1 rounded-full border border-[var(--border)] px-3.5 py-1.5 text-sm font-bold"
              onClick={() =>
                setPart(pi, {
                  ...part,
                  acts: [...part.acts, { id: uid(), name: "" }],
                })
              }
            >
              ＋ 演目を追加
            </button>
          </div>
        ))}
        <button
          type="button"
          className="self-start rounded-full border border-[var(--border)] px-3.5 py-1.5 text-base font-bold"
          onClick={() =>
            onChange({
              ...block,
              parts: [
                ...block.parts,
                {
                  id: uid(),
                  title: `${block.parts.length + 1}部`,
                  acts: [],
                },
              ],
            })
          }
        >
          ＋ 部を追加
        </button>
        {block.parts.length === 0 ? (
          <p className="text-xs leading-relaxed text-[var(--dim)]">
            「1部・2部…」に分けて演目を入れると、番号（①②③…）が自動で振られ、進行表にも出演順がそのまま出ます。合計時間は演目の数で計算します。
          </p>
        ) : null}
      </div>

      {/* 出演順リストの読み込み（貼り付け／写真） */}
      <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-3">
        <p className="text-base font-black">出演順リストの読み込み</p>
        <textarea
          aria-label="出演順リストの貼り付け"
          className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2.5 text-base leading-relaxed"
          rows={4}
          value={importText}
          placeholder={"例：\n【1部】\n① K-POP入門\n② HOUSE\n【2部】\n① SOUL WAACK入門"}
          onChange={(e) => setImportText(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--accent-ink)]"
            onClick={() => {
              const parsed = parseShowcaseList(importText);
              if (parsed.length === 0) {
                setImportNote(
                  "読み取れる演目がありませんでした。【○部】の見出しと番号付きの演目で貼ってください。",
                );
                setPreview(null);
              } else {
                setPreview(parsed);
                setImportNote("");
              }
            }}
          >
            貼り付けを読み取る
          </button>
          <label className="flex cursor-pointer items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-bold">
            {photoBusy ? "読み取り中…" : "出演順の写真を選ぶ（JPEG／PNG）"}
            <input
              type="file"
              accept="image/jpeg,image/png"
              aria-label="出演順リストの写真を選ぶ"
              className="sr-only"
              disabled={photoBusy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onShowcasePhoto(f);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        {importNote ? (
          <p className="text-sm text-[var(--amber)]" role="status">
            {importNote}
          </p>
        ) : null}
        {preview ? (
          <div className="rounded-md border border-[var(--accent)] bg-[var(--bg)] p-3">
            <p className="mb-1 text-sm font-black">
              読み取り結果（確認してから取り込んでください）
            </p>
            {preview.map((p, i) => (
              <div key={i} className="mb-1.5">
                <p className="text-sm font-black">
                  【{p.title || `第${i + 1}部`}】
                </p>
                <p className="text-sm leading-relaxed">
                  {p.acts
                    .map((a, ai) => `${circledNumber(ai + 1)} ${a}`)
                    .join("　")}
                </p>
              </div>
            ))}
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-black text-[var(--accent-ink)]"
                onClick={applyPreview}
              >
                この内容で取り込む
              </button>
              <button
                type="button"
                className="rounded-md border border-[var(--border)] px-4 py-2 text-sm font-bold"
                onClick={() => setPreview(null)}
              >
                やめる
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ブロック種別ごとの色分け。編集画面と進行表で同じ色を使う：
// band = 帯・バッジの色、sheet = 進行表（白紙）での行の淡い背景、
// editor = 編集画面（ダーク）でのカードの淡い背景。
// 色は帯と淡い背景だけに絞り、文字は常に黒／白ベースで潰れないようにする。
type KindColorKey =
  | "qual1"
  | "qual2"
  | "tournament-BEST16"
  | "tournament-BEST8"
  | "tournament-BEST4"
  | "tournament-FINAL"
  | "showcase"
  | "break"
  | "result"
  | "simple";

type PaletteEntry = { band: string; sheet: string; editor: string };

const KIND_PALETTE: Record<KindColorKey, PaletteEntry> = {
  qual1: { band: "#2563eb", sheet: "#e9f1fe", editor: "rgba(37, 99, 235, 0.17)" },
  qual2: { band: "#7c3aed", sheet: "#f1eafd", editor: "rgba(124, 58, 237, 0.19)" },
  // 1on1は開始ラウンドごとに赤系で段階を付ける（決勝に近づくほど濃く）。
  "tournament-BEST16": { band: "#ea580c", sheet: "#fdeee2", editor: "rgba(234, 88, 12, 0.18)" },
  "tournament-BEST8": { band: "#d63a2f", sheet: "#fbeae8", editor: "rgba(214, 58, 47, 0.17)" },
  "tournament-BEST4": { band: "#b3122e", sheet: "#f9e6ea", editor: "rgba(179, 18, 46, 0.17)" },
  "tournament-FINAL": { band: "#7f1d2d", sheet: "#f3e3e6", editor: "rgba(127, 29, 45, 0.20)" },
  showcase: { band: "#d97706", sheet: "#fdf0dc", editor: "rgba(217, 119, 6, 0.19)" },
  break: { band: "#1e9e62", sheet: "#e6f5ec", editor: "rgba(30, 158, 98, 0.17)" },
  result: { band: "#c2267f", sheet: "#fce9f4", editor: "rgba(194, 38, 127, 0.17)" },
  simple: { band: "#6b6257", sheet: "#f1eee9", editor: "rgba(140, 130, 115, 0.17)" },
};

/** トーナメントのラウンド単体の色（山形の段の見出しにも使う）。 */
function roundPalette(round: RoundKey): PaletteEntry {
  return KIND_PALETTE[`tournament-${round}`];
}

function kindColorKey(b: Block): KindColorKey {
  switch (b.kind) {
    case "qualifier":
      // 一次予選と二次予選以降は色を分ける。
      return b.round.trim() === "一次予選" ? "qual1" : "qual2";
    case "tournament":
      // 1on1は「どこから始まるか」で色の段階が変わる。
      return `tournament-${b.fromRound}`;
    case "showcase":
      return "showcase";
    case "break":
      return "break";
    case "result":
      return "result";
    case "simple":
      return "simple";
  }
}

function kindPalette(b: Block): { band: string; sheet: string; editor: string } {
  return KIND_PALETTE[kindColorKey(b)];
}

const KIND_BADGE: Record<Block["kind"], string> = {
  qualifier: "予選サークル",
  tournament: "1on1",
  showcase: "ショーケース",
  break: "休憩",
  result: "結果発表",
  simple: "その他",
};

function BlockCard({
  doc,
  block,
  index,
  total,
  circleCount,
  roster,
  judgeRoster,
  judgeMax,
  genreOptions,
  divisionOptionsFor,
  entryNames,
  linkedEntries,
  setSize,
  domId,
  active,
  onActivate,
  onDuplicate,
  onDuplicateSet,
  onChange,
  onMove,
  onDelete,
}: {
  doc: EventDoc;
  block: Block;
  index: number;
  total: number;
  circleCount: number;
  roster: string[];
  judgeRoster: string[];
  judgeMax: number;
  genreOptions: string[];
  divisionOptionsFor: (genre: string) => string[];
  entryNames: string[];
  linkedEntries: number | null;
  setSize: number;
  domId: string;
  active: boolean;
  onActivate: () => void;
  onDuplicate: () => void;
  onDuplicateSet: () => void;
  onChange: (b: Block) => void;
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
}) {
  const dur = blockDurationSec(doc, block);
  const title = blockTitle(block);
  const pal = kindPalette(block);
  // 部門の選択肢はこのブロックのジャンルに合わせる。
  const divisionOptions =
    block.kind === "qualifier" ||
    block.kind === "tournament" ||
    block.kind === "showcase"
      ? divisionOptionsFor(block.genre)
      : [];
  return (
    <section
      id={domId}
      onClick={onActivate}
      className={`scroll-mt-6 rounded-[var(--radius)] border border-[var(--border)] p-4 ${
        active ? "outline-2 outline-[var(--accent)]" : ""
      }`}
      style={{
        backgroundColor: pal.editor,
        borderTop: `5px solid ${pal.band}`,
        outlineStyle: active ? "solid" : undefined,
      }}
    >
      <div className="mb-3 flex items-start gap-2">
        <span
          className="mt-0.5 shrink-0 rounded px-2 py-1 text-sm font-black text-white [print-color-adjust:exact]"
          style={{ backgroundColor: pal.band }}
        >
          {KIND_BADGE[block.kind]}
        </span>
        {setSize >= 2 ? (
          <span className="mt-1 shrink-0 rounded border border-[var(--border)] px-1.5 py-0.5 text-[11px] font-black text-[var(--dim)]">
            セット
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="text-lg font-black leading-snug">{title}</p>
          <p className="text-sm text-[var(--dim)]">
            所要 <span className="font-bold text-[var(--text)] tabular-nums">{fmtDur(dur)}</span>
            （{fmtDurJa(dur)}）
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          <button
            type="button"
            aria-label={`${title}を上へ移動`}
            disabled={index === 0}
            className="rounded-md border border-[var(--border)] px-2 text-base disabled:opacity-30"
            onClick={() => onMove(-1)}
          >
            ↑
          </button>
          <button
            type="button"
            aria-label={`${title}を下へ移動`}
            disabled={index === total - 1}
            className="rounded-md border border-[var(--border)] px-2 text-base disabled:opacity-30"
            onClick={() => onMove(1)}
          >
            ↓
          </button>
          <button
            type="button"
            aria-label={`${title}を削除`}
            className="rounded-md border border-[var(--border)] px-2 text-base text-[var(--accent)]"
            onClick={onDelete}
          >
            ✕
          </button>
        </div>
      </div>
      {block.kind === "qualifier" ? (
        <QualifierEditor
          block={block}
          sectionTimes={qualifierSectionTimes(doc, block)}
          circleCount={circleCount}
          genreOptions={genreOptions}
          divisionOptions={divisionOptions}
          linkedEntries={linkedEntries}
          judgeRoster={judgeRoster}
          judgeMax={judgeMax}
          onChange={onChange}
        />
      ) : block.kind === "tournament" ? (
        <TournamentEditor
          block={block}
          circleCount={circleCount}
          genreOptions={genreOptions}
          divisionOptions={divisionOptions}
          judgeRoster={judgeRoster}
          judgeMax={judgeMax}
          entryNames={entryNames}
          onChange={onChange}
        />
      ) : block.kind === "showcase" ? (
        <ShowcaseEditor
          block={block}
          genreOptions={genreOptions}
          divisionOptions={divisionOptions}
          onChange={onChange}
        />
      ) : block.kind === "break" ? (
        <div className="flex flex-col gap-3">
          <PresetField
            label="種類"
            ariaLabel="休憩の種類"
            value={block.title}
            presets={BREAK_PRESETS}
            onChange={(v) => onChange({ ...block, title: v })}
          />
          <div className="grid grid-cols-2 gap-2">
            <NumInput
              label="長さ（分）"
              ariaLabel={`${title}の長さ・分`}
              value={block.minutes}
              max={600}
              suffix="分"
              onChange={(n) => onChange({ ...block, minutes: n })}
            />
            <NumInput
              label="長さ（秒）"
              ariaLabel={`${title}の長さ・秒`}
              value={block.seconds}
              max={59}
              suffix="秒"
              onChange={(n) => onChange({ ...block, seconds: n })}
            />
          </div>
        </div>
      ) : block.kind === "result" ? (
        <div className="flex flex-col gap-3">
          <PresetField
            label="タイトル"
            ariaLabel="結果発表のタイトル"
            value={block.title}
            presets={RESULT_PRESETS}
            customPlaceholder="例：結果発表"
            onChange={(v) => onChange({ ...block, title: v })}
          />
          <div className="grid grid-cols-2 gap-2">
            <NumInput
              label="長さ（分）"
              ariaLabel={`${title}の長さ・分`}
              value={block.minutes}
              max={600}
              suffix="分"
              onChange={(n) => onChange({ ...block, minutes: n })}
            />
            <NumInput
              label="長さ（秒）"
              ariaLabel={`${title}の長さ・秒`}
              value={block.seconds}
              max={59}
              suffix="秒"
              onChange={(n) => onChange({ ...block, seconds: n })}
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <PresetField
            label="タイトル"
            ariaLabel="その他のタイトル"
            value={block.title}
            presets={SIMPLE_PRESETS}
            customPlaceholder="例：ゲストショー"
            onChange={(v) => onChange({ ...block, title: v })}
          />
          <div className="grid grid-cols-2 gap-2">
            <NumInput
              label="長さ（分）"
              ariaLabel={`${title}の長さ・分`}
              value={block.minutes}
              max={600}
              suffix="分"
              onChange={(n) => onChange({ ...block, minutes: n })}
            />
            <NumInput
              label="長さ（秒）"
              ariaLabel={`${title}の長さ・秒`}
              value={block.seconds}
              max={59}
              suffix="秒"
              onChange={(n) => onChange({ ...block, seconds: n })}
            />
          </div>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-[var(--border)] pt-3">
        <div className="w-48 shrink-0">
          <NumInput
            label="転換時間（このブロックの後）"
            ariaLabel={`${title}の後の転換時間`}
            value={block.gapAfterMin}
            max={120}
            suffix="分"
            onChange={(n) => onChange({ ...block, gapAfterMin: n })}
          />
        </div>
        <p className="min-w-40 flex-1 pb-1 text-sm leading-relaxed text-[var(--dim)]">
          次のブロックとの間の転換時間。進行表の時系列・累計にも入ります（0分＝転換なし）。ショーケース内の入れ替え時間とは別です。
        </p>
      </div>
      <div className="mt-3 border-t border-[var(--border)] pt-3">
        <TimekeepersField
          title={title}
          roster={roster}
          timekeepers={block.timekeepers}
          onChange={(tks) => onChange({ ...block, timekeepers: tks })}
        />
      </div>
      <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--border)] pt-3">
        <button
          type="button"
          aria-label={`${title}を複製`}
          className="min-w-40 flex-1 rounded-md bg-[var(--accent)] px-3 py-2.5 text-base font-black text-[var(--accent-ink)]"
          onClick={onDuplicate}
        >
          このブロックを複製
        </button>
        {setSize >= 2 ? (
          <button
            type="button"
            aria-label={`${title}のセットを複製`}
            className="min-w-40 flex-1 rounded-md border-2 border-[var(--accent)] px-3 py-2.5 text-base font-black text-[var(--text)]"
            onClick={onDuplicateSet}
          >
            セットごと複製（{setSize}ブロック）
          </button>
        ) : null}
      </div>
    </section>
  );
}

// ---------- run sheet (A4) ----------

/**
 * 当日対応パネル（タイムスケジュール画面の上、印刷には出ない）。
 * 実際の開始時刻か遅れた分数を入れると、イベント全体の予想時刻が
 * その場でずれる。途中のブロックの遅れは進行表の各行の
 * 「実際の開始」に入れる（そちらはそのブロック以降が再計算される）。
 */
function DayOfPanel({
  doc,
  onEventActualStart,
}: {
  doc: EventDoc;
  onEventActualStart: (v: string) => void;
}) {
  const offset = actualOffsetSec(doc.startTime, doc.actualStartTime);
  const delayMin = offset === null ? null : Math.round(offset / 60);
  const setDelay = (min: number) =>
    onEventActualStart(clockAt(doc.startTime, clamp(min, -720, 720) * 60));
  return (
    <section
      aria-label="当日の進行（開始のずれ対応）"
      className="no-print mx-auto mb-3 w-full max-w-[820px] rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3.5"
    >
      <p className="text-base font-black">当日の進行：開始が遅れたら</p>
      <p className="mt-0.5 text-sm leading-relaxed text-[var(--dim)]">
        実際の開始時刻（または遅れた分数）を入れると、全体の開始予想・累計・終了予定がその場でずれます。途中のブロックが遅れた時は、進行表の各行の「実際の開始」に入れると、そこから先が実績ベースで再計算されます。
      </p>
      <div className="mt-2.5 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-bold text-[var(--dim)]">
            実際の開始時刻
          </span>
          <input
            type="time"
            aria-label="イベント全体の実際の開始時刻"
            className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 text-base font-bold tabular-nums"
            value={doc.actualStartTime}
            onChange={(e) => onEventActualStart(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-bold text-[var(--dim)]">
            遅れ（分）
          </span>
          <input
            type="number"
            inputMode="numeric"
            aria-label="予定開始からの遅れ（分）"
            className="w-24 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 text-base font-bold tabular-nums"
            value={delayMin ?? ""}
            onChange={(e) => {
              const v = e.target.value;
              if (v.trim() === "") {
                onEventActualStart("");
                return;
              }
              const n = parseInt(v, 10);
              if (Number.isFinite(n)) setDelay(n);
            }}
          />
        </label>
        <div className="flex flex-wrap gap-1.5 pb-0.5">
          {[5, 10, 15, 30].map((m) => (
            <button
              key={m}
              type="button"
              aria-label={`開始を${m}分遅れにする`}
              aria-pressed={delayMin === m}
              className={`rounded-full px-3 py-1.5 text-sm font-bold ${
                delayMin === m
                  ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                  : "border border-[var(--border)] text-[var(--text)]"
              }`}
              onClick={() => setDelay(m)}
            >
              +{m}分
            </button>
          ))}
          <button
            type="button"
            aria-label="実際の開始時刻を消して予定どおりに戻す"
            className="rounded-full border border-[var(--border)] px-3 py-1.5 text-sm font-bold text-[var(--text)]"
            onClick={() => onEventActualStart("")}
          >
            予定に戻す
          </button>
        </div>
      </div>
      <p className="mt-2 text-sm font-bold" aria-live="polite">
        {delayMin === null
          ? "いまは予定どおりの時刻で表示しています。"
          : delayMin > 0
            ? `予定より${delayMin}分遅れで進行中：以降の予想時刻は自動でずれています。`
            : delayMin < 0
              ? `予定より${-delayMin}分早く開始：以降の予想時刻は自動でずれています。`
              : "定刻どおり開始しました。"}
      </p>
    </section>
  );
}

function Sheet({
  doc,
  onToggleDone,
  onActualStart,
}: {
  doc: EventDoc;
  onToggleDone: (id: string) => void;
  onActualStart: (id: string, value: string) => void;
}) {
  const { rows, totalSec, endSec } = buildSheet(doc);
  const evOffset = actualOffsetSec(doc.startTime, doc.actualStartTime);
  const evDelayText =
    evOffset === null || evOffset === 0
      ? null
      : evOffset > 0
        ? `実際 ${doc.actualStartTime} 開始（${Math.round(evOffset / 60)}分遅れ）`
        : `実際 ${doc.actualStartTime} 開始（${Math.round(-evOffset / 60)}分早く開始）`;
  const doneCount = rows.filter((r) => r.block.done).length;
  const nextId = rows.find((r) => !r.block.done)?.block.id;
  const genreDjRows = doc.genreDjs.filter((g) => g.genre.trim() || g.dj.trim());
  const earlyJudgeText = (tb: TournamentBlock): string => {
    const parts = tb.earlyCircleJudges
      .slice(0, Math.max(1, Math.min(4, tb.circlesUsed)))
      .map((list, i) => {
        const label = nameListLabel(list);
        return label ? `${CIRCLE_LETTERS[i]}：${label}` : "";
      })
      .filter((x) => x);
    return parts.length > 0 ? `同時進行ジャッジ ${parts.join(" ／ ")}` : "";
  };
  const singleJudgeText = (tb: TournamentBlock): string => {
    if (tb.singleFromRound === "NONE") return "";
    const label = nameListLabel(tb.singleJudges);
    return label ? `1サークルジャッジ ${label}` : "";
  };
  return (
    <div className="print-sheet mx-auto w-full max-w-[820px] rounded-sm bg-[var(--paper)] px-4 py-5 text-[var(--ink)] shadow-2xl [color-scheme:light] sm:px-8 sm:py-7">
      <p className="text-xs font-black tracking-[0.3em] text-[var(--accent)]">
        進行タイムスケジュール
      </p>
      <h2 className="mt-1 text-3xl font-black leading-tight sm:text-4xl">
        {doc.name.trim() || "（イベント名 未入力）"}
      </h2>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-b-4 border-[var(--ink)] pb-3 text-sm font-bold">
        {doc.date.trim() ? <span>{doc.date}</span> : null}
        {doc.venue.trim() ? <span>{doc.venue}</span> : null}
        <span>
          開始 {doc.startTime}
          {evDelayText ? `（${evDelayText}）` : ""} ／ 終了予定{" "}
          {clockAt(doc.startTime, endSec)}
        </span>
        <span>合計 {fmtDurJa(totalSec)}</span>
        {rows.length > 0 ? (
          <span>
            進行 {doneCount} / {rows.length} 完了
          </span>
        ) : null}
      </div>

      {/* staff */}
      <div className="mt-3 border-b border-[var(--paper-border)] pb-3">
        <p className="text-base">
          <span className="font-black">MC</span>：
          {doc.mc.trim() || "—"}
        </p>
        {doc.djMode === "venue" ? (
          <p className="mt-0.5 text-base">
            <span className="font-black">DJ</span>：
            {doc.venueDj.trim() || "—"}
          </p>
        ) : genreDjRows.length > 0 ? (
          genreDjRows.map((g) => (
            <p key={g.id} className="mt-0.5 text-base">
              <span className="font-black">
                DJ（{g.genre.trim() || "ジャンル未設定"}）
              </span>
              ：{g.dj.trim() || "—"}
            </p>
          ))
        ) : (
          <p className="mt-0.5 text-base">
            <span className="font-black">DJ</span>：—
          </p>
        )}
      </div>

      {/* rows */}
      <div className="mt-2">
        <div className="grid grid-cols-[4.7rem_1fr_3.8rem_3.8rem_2.3rem] items-end gap-1 border-b-2 border-[var(--ink)] py-2 text-sm font-black sm:grid-cols-[5.8rem_1fr_4.2rem_4.2rem_2.5rem]">
          <span>予想時刻／経過</span>
          <span>内容</span>
          <span className="text-right">所要</span>
          <span className="text-right">累計</span>
          <span className="text-center">✓</span>
        </div>
        {rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--ink-dim)]">
            まだプログラムがありません。「編集」タブからブロックを追加してください。
          </p>
        ) : (
          rows.map((row, ri) => {
            const b = row.block;
            const isNext = b.id === nextId;
            const gapMin = Math.max(0, Math.floor(b.gapAfterMin) || 0);
            const showGap = gapMin > 0 && ri < rows.length - 1;
            const pal = kindPalette(b);
            const origin = durationOrigin(b);
            const detail = blockDetail(doc, b);
            const dj = djForBlock(doc, b);
            const keepers = blockTimekeepers(b);
            const staffLine = [
              dj ? `DJ：${dj}` : "",
              keepers.length > 0
                ? `タイムキーパー：${keepers.join("・")}`
                : "",
              b.kind === "qualifier" && b.judges.some((j) => j.trim())
                ? `ジャッジ：${nameListLabel(b.judges)}`
                : "",
              b.kind === "tournament" && hasEarlierParallelRounds(b)
                ? earlyJudgeText(b)
                : "",
              b.kind === "tournament" ? singleJudgeText(b) : "",
            ]
              .filter((s) => s)
              .join(" ／ ");
            return (
              <Fragment key={b.id}>
              <div
                style={{
                  borderLeft: `6px solid ${pal.band}`,
                  backgroundColor: pal.sheet,
                  boxShadow: isNext
                    ? "inset 0 0 0 2px var(--accent)"
                    : undefined,
                }}
                className={`grid grid-cols-[4.7rem_1fr_3.8rem_3.8rem_2.3rem] items-center gap-1 border-b border-[var(--paper-border)] py-3 pl-2 [print-color-adjust:exact] sm:grid-cols-[5.8rem_1fr_4.2rem_4.2rem_2.5rem] ${
                  b.done ? "opacity-45" : ""
                }`}
              >
                <span className="flex flex-col">
                  <span className="text-xl font-black leading-tight tabular-nums">
                    {clockAt(doc.startTime, row.startSec)}
                    {row.anchored ? "" : "頃"}
                  </span>
                  {row.anchored ? (
                    <span className="mt-0.5 w-fit rounded-sm bg-[var(--accent)] px-1 py-px text-[10px] font-black text-white [print-color-adjust:exact]">
                      実績
                    </span>
                  ) : null}
                  <span className="text-xs font-bold tabular-nums text-[var(--ink-dim)]">
                    {fmtStartPlus(row.startSec)}
                  </span>
                </span>
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`text-lg font-black leading-snug ${b.done ? "line-through" : ""}`}
                    >
                      {blockTitle(b)}
                    </span>
                    {isNext ? (
                      <span className="rounded-sm bg-[var(--accent)] px-1.5 py-0.5 text-xs font-black text-white">
                        NEXT
                      </span>
                    ) : null}
                  </span>
                  {detail ? (
                    <span className="block text-sm font-bold leading-relaxed text-[var(--ink-dim)]">
                      {detail}
                    </span>
                  ) : null}
                  {staffLine ? (
                    <span className="block text-sm font-bold leading-relaxed text-[var(--ink-dim)]">
                      {staffLine}
                    </span>
                  ) : null}
                  {b.kind === "showcase" && b.parts.length > 0 ? (
                    <span className="mt-1 block text-sm leading-relaxed">
                      {b.parts.map((p, pi) => (
                        <span key={p.id} className="mb-1 block">
                          <span className="font-black">
                            【{p.title || `第${pi + 1}部`}】
                          </span>{" "}
                          {p.acts
                            .map((a, ai) => `${circledNumber(ai + 1)} ${a.name}`)
                            .join("　")}
                        </span>
                      ))}
                    </span>
                  ) : null}
                  <span className="block text-sm text-[var(--ink-dim)]">
                    〜{clockAt(doc.startTime, row.endSec)} 終了
                  </span>
                  <span className="no-print mt-1.5 flex flex-wrap items-center gap-1.5">
                    <label className="flex items-center gap-1 text-xs font-bold text-[var(--ink-dim)]">
                      実際の開始
                      <input
                        type="time"
                        aria-label={`${blockTitle(b)}の実際の開始時刻`}
                        className="rounded border border-[var(--paper-border)] bg-white px-1.5 py-0.5 text-sm font-bold text-[var(--ink)] tabular-nums"
                        value={b.actualStart}
                        onChange={(e) => onActualStart(b.id, e.target.value)}
                      />
                    </label>
                    {b.actualStart ? (
                      <button
                        type="button"
                        aria-label={`${blockTitle(b)}の実際の開始時刻を消す`}
                        className="rounded border border-[var(--paper-border)] px-1.5 py-0.5 text-xs font-bold text-[var(--ink-dim)]"
                        onClick={() => onActualStart(b.id, "")}
                      >
                        消す
                      </button>
                    ) : null}
                  </span>
                </span>
                <span className="flex flex-col items-end">
                  <span className="text-sm font-black tabular-nums sm:text-base">
                    {fmtDur(row.durationSec)}
                  </span>
                  {origin === "calc" ? (
                    <span className="mt-0.5 rounded-sm border border-[var(--ink-dim)] px-1 py-px text-[10px] font-black leading-tight text-[var(--ink-dim)] [print-color-adjust:exact]">
                      計算
                    </span>
                  ) : origin === "override" ? (
                    <span className="mt-0.5 rounded-sm bg-[var(--ink)] px-1 py-px text-[10px] font-black leading-tight text-white [print-color-adjust:exact]">
                      手動
                    </span>
                  ) : null}
                </span>
                <span className="text-right text-sm font-bold tabular-nums text-[var(--ink-dim)] sm:text-base">
                  {fmtDur(row.endSec)}
                </span>
                <span className="flex justify-center">
                  <label className="flex h-9 w-9 cursor-pointer items-center justify-center">
                    <input
                      type="checkbox"
                      aria-label={`${blockTitle(b)}を${b.done ? "未完了に戻す" : "完了にする"}`}
                      className="h-6 w-6 accent-[#e03a1e]"
                      checked={b.done}
                      onChange={() => onToggleDone(b.id)}
                    />
                  </label>
                </span>
              </div>
              {showGap ? (
                <div
                  aria-label={`転換 ${gapMin}分`}
                  className="grid grid-cols-[4.7rem_1fr_3.8rem_3.8rem_2.3rem] items-center gap-1 border-b border-[var(--paper-border)] bg-[#f4f1ec] py-1.5 pl-2 [print-color-adjust:exact] sm:grid-cols-[5.8rem_1fr_4.2rem_4.2rem_2.5rem]"
                  style={{ borderLeft: "6px solid #b8b0a2" }}
                >
                  <span className="flex flex-col">
                    <span className="text-sm font-black leading-tight tabular-nums text-[var(--ink-dim)]">
                      {clockAt(doc.startTime, row.endSec)}頃
                    </span>
                    <span className="text-[11px] font-bold tabular-nums text-[var(--ink-dim)]">
                      {fmtStartPlus(row.endSec)}
                    </span>
                  </span>
                  <span className="text-sm font-black tracking-[0.35em] text-[var(--ink-dim)]">
                    転換
                  </span>
                  <span className="text-right text-sm font-black tabular-nums text-[var(--ink-dim)]">
                    {fmtDur(gapMin * 60)}
                  </span>
                  <span className="text-right text-sm font-bold tabular-nums text-[var(--ink-dim)]">
                    {fmtDur(row.endSec + gapMin * 60)}
                  </span>
                  <span />
                </div>
              ) : null}
              </Fragment>
            );
          })
        )}
        {rows.length > 0 ? (
          <div className="flex items-baseline justify-between pt-3 text-base font-black">
            <span>終了予定</span>
            <span className="tabular-nums">
              {clockAt(doc.startTime, endSec)}（合計 {fmtDur(totalSec)}）
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

type SheetRows = ReturnType<typeof buildSheet>["rows"];

/**
 * Per-circle member groups for one qualifier block (screen + print).
 * Circles are split per genre+division section: each section restarts
 * at A, and a person's stored circle letter is respected inside their
 * own section.
 */
function CircleGroups({
  doc,
  block,
  tone,
}: {
  doc: EventDoc;
  block: QualifierBlock;
  tone: "paper" | "dark";
}) {
  const people = entriesForQualifier(doc, block);
  const sections = circleSectionsForQualifier(doc, block);
  const dim =
    tone === "paper" ? "text-[var(--ink-dim)]" : "text-[var(--dim)]";
  const card =
    tone === "paper"
      ? "border-[var(--paper-border)]"
      : "border-[var(--border)] bg-[var(--surface)]";
  return (
    <div className="mt-4">
      <p className="text-base font-black">
        {blockTitle(block)}
        <span className={`ml-2 text-sm font-bold ${dim}`}>
          {people.length}人
        </span>
      </p>
      {people.length === 0 ? (
        <p className={`mt-1 text-sm ${dim}`}>
          このジャンル／部門に合うエントリーは読み込まれていません。
        </p>
      ) : (
        sections.map((sec) => (
          <div key={`${sec.genre}\n${sec.division}`} className="mt-3">
            <p className="text-sm font-black">
              {sec.label || "（ジャンル／部門なし）"}
              <span className={`ml-2 text-sm font-bold ${dim}`}>
                {sec.people.length}人 ／ {sec.groups.length}サークル
              </span>
            </p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {sec.groups.map((g) => {
                const color = circleColorAt(
                  Math.max(0, circleIndexFromLetter(g.label)),
                );
                return (
                  <div
                    key={g.label}
                    className={`rounded border p-2.5 ${card}`}
                    style={{ borderTop: `3px solid ${color.bg}` }}
                  >
                    <p className="mb-1 flex items-center gap-2 text-sm font-black">
                      <span
                        className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-black [print-color-adjust:exact]"
                        style={{ backgroundColor: color.bg, color: color.ink }}
                      >
                        {g.label}
                      </span>
                      {g.label}サークル
                      <span className={dim}>{g.members.length}人</span>
                    </p>
                    {g.members.length === 0 ? (
                      <p className={`text-sm ${dim}`}>（なし）</p>
                    ) : (
                      <ol className="list-decimal pl-5 text-sm leading-relaxed">
                        {g.members.map((m) => (
                          <li key={m.id}>{m.name}</li>
                        ))}
                      </ol>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

/** Print appendix (page 2+): circle rosters per qualifier block. */
function RosterAppendix({ doc }: { doc: EventDoc }) {
  const qualifiers = doc.blocks.filter(
    (b): b is QualifierBlock => b.kind === "qualifier",
  );
  if (doc.entriesList.length === 0 || qualifiers.length === 0) return null;
  return (
    <div className="print-sheet mx-auto mt-6 w-full max-w-[820px] break-before-page rounded-sm bg-[var(--paper)] px-4 py-5 text-[var(--ink)] shadow-2xl [color-scheme:light] sm:px-8 sm:py-7">
      <p className="text-xs font-black tracking-[0.3em] text-[var(--accent)]">
        付属：サークル別名簿
      </p>
      <h3 className="mt-1 border-b-4 border-[var(--ink)] pb-2 text-2xl font-black leading-tight">
        {doc.name.trim() || "（イベント名 未入力）"}
      </h3>
      {qualifiers.map((b) => (
        <CircleGroups key={b.id} doc={doc} block={b} tone="paper" />
      ))}
    </div>
  );
}

/** Print appendix (after the roster): one bracket sheet per tournament. */
function BracketPrintAppendix({ doc }: { doc: EventDoc }) {
  const tournaments = doc.blocks.filter(
    (b): b is TournamentBlock => b.kind === "tournament",
  );
  if (tournaments.length === 0) return null;
  return (
    <div className="hidden print:block">
      {tournaments.map((b) => (
        <div
          key={b.id}
          className="print-sheet bracket-page mx-auto mt-6 w-full max-w-[820px] break-before-page rounded-sm bg-[var(--paper)] px-4 py-5 text-[var(--ink)] [color-scheme:light] sm:px-8 sm:py-7"
        >
          <p className="text-xs font-black tracking-[0.3em] text-[var(--accent)]">
            トーナメント表
          </p>
          <h3 className="mt-1 border-b-4 border-[var(--ink)] pb-2 text-2xl font-black leading-tight">
            {blockTitle(b)}
          </h3>
          <div className="mt-3">
            <BracketView block={b} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Editable list of short strings (genre / division masters). */
function MasterListEditor({
  title,
  values,
  onChange,
  ariaPrefix,
  placeholder,
  addLabel,
}: {
  title: string;
  values: string[];
  onChange: (v: string[]) => void;
  ariaPrefix: string;
  placeholder: string;
  addLabel: string;
}) {
  return (
    <div>
      <p className="mb-2 text-base font-black">{title}</p>
      <div className="flex flex-col gap-1.5">
        {values.map((v, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <input
              type="text"
              aria-label={`${ariaPrefix} ${i + 1}`}
              className="min-w-0 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2.5 text-base text-[var(--text)]"
              value={v}
              placeholder={placeholder}
              onChange={(e) =>
                onChange(values.map((x, xi) => (xi === i ? e.target.value : x)))
              }
            />
            <button
              type="button"
              aria-label={`${ariaPrefix} ${i + 1}を削除`}
              className="shrink-0 rounded-md border border-[var(--border)] px-2 text-base text-[var(--accent)]"
              onClick={() => onChange(values.filter((_, xi) => xi !== i))}
            >
              ✕
            </button>
          </div>
        ))}
        <button
          type="button"
          className="self-start rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-base font-bold"
          onClick={() => onChange([...values, ""])}
        >
          {addLabel}
        </button>
      </div>
    </div>
  );
}

/** Editable name list, shared by the staff roster and the judge roster. */
function NameRosterList({
  names,
  ariaPrefix,
  placeholder,
  addLabel,
  onChange,
}: {
  names: string[];
  ariaPrefix: string;
  placeholder: string;
  addLabel: string;
  onChange: (v: string[]) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      {names.map((name, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <input
            type="text"
            aria-label={`${ariaPrefix} ${i + 1}人目`}
            className="min-w-0 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2.5 text-base text-[var(--text)]"
            value={name}
            placeholder={placeholder}
            onChange={(e) =>
              onChange(names.map((s, si) => (si === i ? e.target.value : s)))
            }
          />
          <button
            type="button"
            aria-label={`${ariaPrefix} ${i + 1}人目を削除`}
            className="shrink-0 rounded-md border border-[var(--border)] px-2 text-base text-[var(--accent)]"
            onClick={() => onChange(names.filter((_, si) => si !== i))}
          >
            ✕
          </button>
        </div>
      ))}
      <button
        type="button"
        className="self-start rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-base font-bold"
        onClick={() => onChange([...names, ""])}
      >
        {addLabel}
      </button>
    </div>
  );
}

/** True while the viewport matches the query (re-renders on change). */
function useMedia(query: string): boolean {
  const [matches, setMatches] = useState<boolean>(
    () =>
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia(query).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}

/**
 * One settings section: a card with a numbered heading and a one-line
 * "what goes here" description. On narrow screens it collapses to just
 * its heading (tap to open) so the settings page is not one long
 * column; on wide screens sections sit in a two-column grid, always
 * open.
 */
function SettingsSection({
  step,
  title,
  description,
  collapsible,
  open,
  onToggle,
  className,
  children,
}: {
  step: string;
  title: string;
  description: string;
  collapsible: boolean;
  open: boolean;
  onToggle: () => void;
  className?: string;
  children: ReactNode;
}) {
  const chip = (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-base font-black text-white">
      {step}
    </span>
  );
  return (
    <section
      className={`rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-2)] p-4 sm:p-6 ${className ?? ""}`}
    >
      {collapsible ? (
        <button
          type="button"
          aria-expanded={open}
          aria-label={`${title}を${open ? "閉じる" : "開く"}`}
          className="flex w-full items-center gap-2.5 text-left"
          onClick={onToggle}
        >
          {chip}
          <span className="min-w-0 flex-1">
            <span className="block text-xl font-black">{title}</span>
            <span className="block text-sm leading-snug text-[var(--dim)]">
              {description}
            </span>
          </span>
          <span
            aria-hidden="true"
            className={`shrink-0 text-xl font-black text-[var(--dim)] transition-transform ${open ? "rotate-180" : ""}`}
          >
            ▾
          </span>
        </button>
      ) : (
        <>
          <h3 className="mb-1 flex items-center gap-2.5 text-xl font-black">
            {chip}
            {title}
          </h3>
          <p className="mb-4 text-sm leading-relaxed text-[var(--dim)]">
            {description}
          </p>
        </>
      )}
      {!collapsible || open ? (
        <div className={collapsible ? "mt-4" : undefined}>{children}</div>
      ) : null}
    </section>
  );
}

// ---------- voice input (Web Speech API, ja-JP) ----------

type SpeechResultItem = { transcript: string };
type SpeechResultEventLike = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: SpeechResultItem }>;
};
type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: SpeechResultEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function speechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Textarea with a microphone button (Web Speech API, ja-JP). Dictated
 * text is appended to the current value and stays fully editable.
 * When the browser has no speech recognition, it renders as a plain
 * textarea (the MC page shows one note about that).
 */
function VoiceTextarea({
  label,
  value,
  placeholder,
  rows,
  onChange,
}: {
  label: string;
  value: string;
  placeholder?: string;
  rows: number;
  onChange: (v: string) => void;
}) {
  const supported = speechRecognitionCtor() !== null;
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(
    () => () => {
      recRef.current?.stop();
    },
    [],
  );

  const toggle = () => {
    const Ctor = speechRecognitionCtor();
    if (!Ctor) return;
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    const rec = new Ctor();
    rec.lang = "ja-JP";
    rec.interimResults = false;
    rec.continuous = true;
    rec.onresult = (e) => {
      let text = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r && r.isFinal) text += r[0]?.transcript ?? "";
      }
      if (text) onChange(valueRef.current + text);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  };

  return (
    <div>
      <textarea
        aria-label={label}
        className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2.5 text-base leading-relaxed text-[var(--text)]"
        rows={rows}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      {supported ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-label={`${label}に音声入力`}
            aria-pressed={listening}
            className={`rounded-md px-3.5 py-2 text-sm font-black ${
              listening
                ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                : "border border-[var(--border)] bg-[var(--surface)]"
            }`}
            onClick={toggle}
          >
            {listening ? "停止する" : "音声入力"}
          </button>
          {listening ? (
            <span className="flex items-center gap-1.5 text-sm font-bold text-[var(--accent)]">
              <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-[var(--accent)]" />
              録音中… 話した内容がそのまま入ります
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

// ---------- editor screen ----------

type EditorPage =
  | "home"
  | "edit"
  | "program"
  | "summary"
  | "sheet"
  | "brackets"
  | "entries"
  | "circle"
  | "mc";

const PAGE_TITLES: Record<EditorPage, string> = {
  home: "トップ",
  edit: "セットアップ",
  program: "プログラム",
  summary: "まとめビュー",
  sheet: "タイムスケジュール",
  brackets: "トーナメント表",
  entries: "エントリー者",
  circle: "サークル",
  mc: "MC台本・注意事項",
};

/** Pages that belong to the one editing workspace (tabbed, not separate apps). */
const WORKSPACE_PAGES: EditorPage[] = [
  "edit",
  "program",
  "brackets",
  "entries",
  "mc",
];

function EventEditor({
  eventId,
  onBack,
}: {
  eventId: number;
  onBack: () => void;
}) {
  const queryClient = useQueryClient();
  const loaded = useQuery({
    queryKey: ["event", eventId],
    queryFn: () => api.getEvent({ id: eventId }),
  });
  const [doc, setDoc] = useState<EventDoc | null>(null);
  const [page, setPage] = useState<EditorPage>("home");
  // 設定画面のレイアウト：広い画面ではセクションを2列グリッドに並べ、
  // 狭い画面ではセクションを開閉式にして縦一列の長いスクロールを避ける。
  const wide = useMedia("(min-width: 1024px)");
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    staff: true,
  });
  const sectionOpen = (key: string) => wide || !!openSections[key];
  const toggleSection = (key: string) =>
    setOpenSections((m) => ({ ...m, [key]: !m[key] }));
  const veryWide = useMedia("(min-width: 1536px)");
  // 左のミニ・タイムスケジュール（スマホでは上のチップ列）で編集中の
  // ブロックをハイライトし、タップでそのブロックの設定へ移動する。
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const jumpToBlock = (id: string) => {
    setActiveBlockId(id);
    setPage("program");
    window.setTimeout(() => {
      document
        .getElementById(`block-card-${id}`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  };
  const [circleIdx, setCircleIdx] = useState(0);
  const [bracketId, setBracketId] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState("");
  const [importMsg, setImportMsg] = useState("");
  const [bulkGapMin, setBulkGapMin] = useState(5);
  // 写真読み込みの候補（フックは早期リターンより前に置くこと）。
  type PhotoCandidate = { name: string; genre: string; division: string };
  const [photoCandidates, setPhotoCandidates] = useState<
    PhotoCandidate[] | null
  >(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoMsg, setPhotoMsg] = useState("");
  const readPhotoMutation = useMutation({
    mutationFn: async (args: { dataBase64: string; mimeType: string }) =>
      await api.readEntryPhoto(args),
  });
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const lastSavedRef = useRef<string>("");

  useEffect(() => {
    if (loaded.data && doc === null) {
      const parsed = parseDoc(loaded.data.doc);
      setDoc(parsed);
      lastSavedRef.current = JSON.stringify(parsed);
    }
  }, [loaded.data, doc]);

  const save = useMutation({
    mutationFn: async (d: EventDoc) =>
      await api.saveEvent({
        id: eventId,
        name: d.name,
        doc: JSON.stringify(d),
      }),
    onSuccess: (_r, d) => {
      lastSavedRef.current = JSON.stringify(d);
      setSaveState("saved");
      queryClient.invalidateQueries({ queryKey: ["events"] });
    },
    onError: () => setSaveState("error"),
  });
  const saveRef = useRef(save);
  saveRef.current = save;

  useEffect(() => {
    if (!doc) return;
    const serialized = JSON.stringify(doc);
    if (serialized === lastSavedRef.current) return;
    setSaveState("saving");
    const t = setTimeout(() => {
      saveRef.current.mutate(doc);
    }, 800);
    return () => clearTimeout(t);
  }, [doc]);

  if (loaded.error && doc === null) {
    return (
      <main className="px-4 py-10 text-center">
        <p className="text-[var(--accent)]">読み込めませんでした。</p>
        <button
          type="button"
          className="mt-3 rounded-md border border-[var(--border)] px-4 py-2 font-bold"
          onClick={onBack}
        >
          一覧へ戻る
        </button>
      </main>
    );
  }
  if (loaded.isPending || doc === null) {
    return (
      <main className="px-4 py-10 text-center text-[var(--dim)]">読み込み中…</main>
    );
  }

  const update = (fn: (d: EventDoc) => EventDoc) =>
    setDoc((prev) => (prev ? syncPickupLinks(fn(prev)) : prev));
  const updateBlock = (id: string, nb: Block) =>
    update((d) => ({
      ...d,
      blocks: d.blocks.map((b) => {
        if (b.id !== id) return b;
        // ジャンルを変えたとき、そのジャンル専用の部門リストに無い部門が
        // 残っていたら消す（例：HOUSEに変えたら部門はOPENだけになる）。
        if (
          "genre" in b &&
          "genre" in nb &&
          b.genre !== nb.genre &&
          nb.division.trim() &&
          d.genreDivisions[nb.genre.trim()] &&
          !divisionsForGenre(d, nb.genre).includes(nb.division.trim())
        ) {
          return { ...nb, division: "" };
        }
        return nb;
      }),
    }));
  const moveBlock = (index: number, dir: -1 | 1) =>
    update((d) => {
      const blocks = [...d.blocks];
      const target = index + dir;
      if (target < 0 || target >= blocks.length) return d;
      const [item] = blocks.splice(index, 1);
      if (!item) return d;
      blocks.splice(target, 0, item);
      return { ...d, blocks };
    });
  const deleteBlock = (id: string) =>
    update((d) => ({ ...d, blocks: d.blocks.filter((b) => b.id !== id) }));
  // 複製：設定（サークル数・1ムーブ秒数・PICK UP・担当者など）を全部
  // コピーしてすぐ下に作る。トーナメント表の名前だけは引き継がない。
  const cloneBlock = (b: Block): Block => {
    const copy = JSON.parse(JSON.stringify(b)) as Block;
    copy.id = uid();
    copy.done = false;
    if (copy.kind === "tournament") copy.bracket = {};
    return copy;
  };
  const duplicateBlockAt = (index: number) =>
    update((d) => {
      const src = d.blocks[index];
      if (!src) return d;
      const blocks = [...d.blocks];
      blocks.splice(index + 1, 0, cloneBlock(src));
      return { ...d, blocks };
    });
  // セットごと複製：同じ setId のブロック全部を新しいセットとして
  // セットの最後のブロックの直後にコピーする（連動はセット内で完結）。
  const duplicateSetAt = (index: number) =>
    update((d) => {
      const src = d.blocks[index];
      if (!src || !src.setId) return d;
      const members = d.blocks.filter((x) => x.setId === src.setId);
      if (members.length < 2) return d;
      const newSetId = uid();
      const copies = members.map((m) => {
        const c = cloneBlock(m);
        c.setId = newSetId;
        return c;
      });
      let lastIdx = -1;
      d.blocks.forEach((x, i) => {
        if (x.setId === src.setId) lastIdx = i;
      });
      const blocks = [...d.blocks];
      blocks.splice(lastIdx + 1, 0, ...copies);
      return { ...d, blocks };
    });
  // このブロックが PICK UP で連動している場合の人数。
  // 連動は厳密：ジャンル＋部門が完全一致する直前ラウンド
  // （二次予選なら一次予選）からだけ読む。一次予選同士・
  // ジャンル違い・部門違いは連動しない（model.ts の
  // linkedPickupEntries が唯一の判定）。
  const linkedEntriesFor = (index: number): number | null =>
    linkedPickupEntries(doc.blocks, index);
  const setSizeFor = (b: Block): number =>
    b.setId ? doc.blocks.filter((x) => x.setId === b.setId).length : 0;
  const toggleDone = (id: string) =>
    update((d) => ({
      ...d,
      blocks: d.blocks.map((b) => (b.id === id ? { ...b, done: !b.done } : b)),
    }));
  // 当日の実績：イベント全体の実際の開始時刻と、ブロックごとの実際の
  // 開始時刻。buildSheet がアンカーとして扱い、以降の予想を再計算する。
  const setEventActualStart = (v: string) =>
    update((d) => ({ ...d, actualStartTime: v }));
  const setBlockActualStart = (id: string, v: string) =>
    update((d) => ({
      ...d,
      blocks: d.blocks.map((b) =>
        b.id === id ? { ...b, actualStart: v } : b,
      ),
    }));
  // 転換時間の一括設定：最後のブロック以外、全部のブロックの後に
  // 同じ転換時間を入れる（個別には各ブロックで変えられる）。
  const applyGapToAll = (min: number) =>
    update((d) => ({
      ...d,
      blocks: d.blocks.map((b, i) =>
        i < d.blocks.length - 1 ? { ...b, gapAfterMin: min } : b,
      ),
    }));

  const rosterNames = Array.from(
    new Set(doc.staffRoster.map((s) => s.trim()).filter((s) => s)),
  );
  // ジャッジ欄の候補はジャッジ名簿だけ（スタッフは混ぜない）。
  const judgeRosterNames = Array.from(
    new Set(doc.judgeRoster.map((s) => s.trim()).filter((s) => s)),
  );

  const genreOptions =
    doc.genreMaster.map((s) => s.trim()).filter((s) => s).length > 0
      ? doc.genreMaster.map((s) => s.trim()).filter((s) => s)
      : GENRE_PRESETS;
  // 部門はジャンルによって違う：ブロックのジャンルに応じた部門リストを返す。
  const divisionOptionsFor = (genre: string) => divisionsForGenre(doc, genre);
  const masterGenres = Array.from(new Set(genreOptions));
  const tournaments = doc.blocks.filter(
    (b): b is TournamentBlock => b.kind === "tournament",
  );
  const qualifiers = doc.blocks.filter(
    (b): b is QualifierBlock => b.kind === "qualifier",
  );
  const activeBracket =
    tournaments.find((b) => b.id === bracketId) ?? tournaments[0];
  const bracketCandidates = activeBracket
    ? entriesForTournament(doc, activeBracket)
    : [];
  const fillNextBracketSlot = (name: string) => {
    if (!activeBracket) return;
    const bracket = { ...activeBracket.bracket };
    let placed = false;
    for (const r of bracketRounds(activeBracket)) {
      for (let i = 0; i < r.matches && !placed; i++) {
        for (const part of ["a", "b"] as const) {
          const k = bracketKey(r.round, i, part);
          if (!bracket[k]?.trim()) {
            bracket[k] = name;
            placed = true;
            break;
          }
        }
      }
      if (placed) break;
    }
    if (placed) {
      updateBlock(activeBracket.id, { ...activeBracket, bracket });
    }
  };
  const sheet = buildSheet(doc);

  // 読み込んだ名簿を登録し、各予選のエントリー人数を名簿に合わせる。
  const applyImport = (
    parsed: { name: string; genre: string; division: string; circle?: string }[],
  ) => {
    const people = parsed.map((pp) => ({
      id: uid(),
      name: pp.name,
      genre: pp.genre,
      division: pp.division,
      circle: pp.circle ?? "",
    }));
    update((d) => {
      const nd: EventDoc = { ...d, entriesList: people };
      return {
        ...nd,
        blocks: nd.blocks.map((b) =>
          b.kind === "qualifier"
            ? { ...b, entries: entriesForQualifier(nd, b).length }
            : b,
        ),
      };
    });
    setImportMsg(
      `${people.length}人を読み込みました。各予選ブロックのエントリー人数も名簿に合わせました。`,
    );
  };

  const doImport = (text: string) => {
    const parsed = parseEntryList(text);
    if (parsed.length === 0) {
      setImportMsg(
        "読み取れる名前がありませんでした。1行に1名（名前,ジャンル,部門,サークル のCSVも可）で入力してください。",
      );
      return;
    }
    applyImport(parsed);
  };

  // 写真読み込み：AIが読み取った候補をその場で直せる状態で出し、
  // ユーザーが確定するまでは登録しない。
  const onPhotoFile = async (f: File) => {
    setPhotoMsg("");
    if (f.type !== "image/jpeg" && f.type !== "image/png") {
      setPhotoMsg("写真はJPEGまたはPNG形式のものを使ってください。");
      return;
    }
    setPhotoBusy(true);
    try {
      const { dataBase64, mimeType } = await fileToBase64(f);
      const res = await readPhotoMutation.mutateAsync({ dataBase64, mimeType });
      const cleaned = res.people
        .map((p) => ({
          name: p.name.trim(),
          genre: p.genre.trim(),
          division: p.division.trim(),
        }))
        .filter((p) => p.name);
      if (cleaned.length === 0) {
        setPhotoMsg(
          "写真から名前を読み取れませんでした。名簿がはっきり写った写真で試してください。",
        );
        setPhotoCandidates(null);
      } else {
        setPhotoCandidates(cleaned);
        setPhotoMsg(
          `${cleaned.length}人の候補を読み取りました。間違いを直してから「この内容で登録する」を押してください。`,
        );
      }
    } catch {
      setPhotoMsg(
        "写真の読み取りに失敗しました。通信状態を確認して、もう一度お試しください。",
      );
    } finally {
      setPhotoBusy(false);
    }
  };
  const confirmPhotoImport = () => {
    if (!photoCandidates) return;
    const people = photoCandidates
      .map((p) => ({
        name: p.name.trim(),
        genre: p.genre.trim(),
        division: p.division.trim(),
      }))
      .filter((p) => p.name);
    if (people.length === 0) {
      setPhotoMsg("登録できる名前がありません。候補に名前を入力してください。");
      return;
    }
    applyImport(people);
    setPhotoCandidates(null);
    setPhotoMsg("");
  };

  const navCardClass =
    "flex flex-col gap-1 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 text-left";
  const textareaClass =
    "w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2.5 text-base leading-relaxed text-[var(--text)]";

  return (
    <div className="mx-auto w-full max-w-[860px] px-3 pb-10 sm:px-4">
      {/* toolbar */}
      <div className="no-print sticky top-0 z-10 -mx-3 flex items-center gap-2 bg-[var(--bg)]/95 px-3 py-2 backdrop-blur sm:-mx-4 sm:px-4">
        <button
          type="button"
          className="shrink-0 rounded-md border border-[var(--border)] px-2.5 py-1.5 text-sm font-bold"
          onClick={onBack}
        >
          ← 一覧
        </button>
        {page !== "home" ? (
          <button
            type="button"
            className="shrink-0 rounded-md border border-[var(--border)] px-2.5 py-1.5 text-sm font-bold"
            onClick={() => setPage("home")}
          >
            トップへ
          </button>
        ) : null}
        <span className="min-w-0 flex-1 truncate text-sm font-black">
          {page === "circle"
            ? `${CIRCLE_LETTERS[circleIdx]}サークル`
            : PAGE_TITLES[page]}
        </span>
        <span className="shrink-0 text-xs text-[var(--dim)]" role="status">
          {saveState === "saving"
            ? "保存中…"
            : saveState === "saved"
              ? "保存済み"
              : saveState === "error"
                ? "保存に失敗しました"
                : ""}
        </span>
        {page === "sheet" || page === "mc" || page === "summary" ? (
          <button
            type="button"
            className="shrink-0 rounded-md bg-[var(--accent)] px-3.5 py-2 text-base font-bold text-[var(--accent-ink)]"
            onClick={() => window.print()}
          >
            印刷
          </button>
        ) : null}
      </div>

      {/* Editing workspace tabs: setup / program / brackets / entries / MC
          all live in this one workspace — no separate pages to get lost in.
          The decide-only items (rosters, masters, DJ, venue, start time)
          sit under セットアップ; the day-to-day flow lives under プログラム. */}
      {WORKSPACE_PAGES.includes(page) ? (
        <div
          className="no-print sticky top-12 z-10 -mx-3 flex gap-1.5 overflow-x-auto bg-[var(--bg)]/95 px-3 py-2 backdrop-blur sm:-mx-4 sm:px-4"
          role="tablist"
          aria-label="編集ワークスペース"
        >
          {(
            [
              { key: "edit", label: "セットアップ" },
              { key: "program", label: "プログラム" },
              { key: "brackets", label: "トーナメント表" },
              { key: "entries", label: "エントリー者" },
              { key: "mc", label: "MC台本" },
            ] as { key: EditorPage; label: string }[]
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={page === t.key}
              aria-label={`${t.label}タブを開く`}
              className={`shrink-0 rounded-full px-3.5 py-2 text-base font-black ${
                page === t.key
                  ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                  : "border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
              }`}
              onClick={() => setPage(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
      ) : null}

      {page === "home" ? (
        <div className="flex flex-col gap-5 pt-2">
          <div>
            <h2 className="text-3xl font-black leading-tight sm:text-4xl">
              {doc.name.trim() || "（イベント名 未入力）"}
            </h2>
            <p className="mt-1 text-sm font-bold text-[var(--dim)]">
              {doc.date.trim() ? `${doc.date}　` : ""}
              {doc.venue.trim() ? `${doc.venue}　` : ""}
              開始 {doc.startTime} ／ 終了予定{" "}
              {clockAt(doc.startTime, sheet.endSec)}（合計{" "}
              {fmtDurJa(sheet.totalSec)}）
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              className={navCardClass}
              aria-label="全体のタイムスケジュールを見る"
              onClick={() => setPage("sheet")}
            >
              <span className="text-lg font-black">タイムスケジュール</span>
              <span className="text-sm text-[var(--dim)]">
                予想時刻・経過・累計が並ぶA4進行表（印刷対応）
              </span>
            </button>
            <button
              type="button"
              className={navCardClass}
              aria-label="まとめビューを見る"
              onClick={() => setPage("summary")}
            >
              <span className="text-lg font-black">まとめビュー</span>
              <span className="text-sm text-[var(--dim)]">
                基本情報→色分けタイムテーブル→各ブロックの詳細が1ページに全部並ぶ（画面用）
              </span>
            </button>
            <button
              type="button"
              className={navCardClass}
              aria-label="進行を作る（プログラム編集）を開く"
              onClick={() => setPage("program")}
            >
              <span className="text-lg font-black">進行を作る</span>
              <span className="text-sm text-[var(--dim)]">
                ジャンル別ミニ進行表とブロック編集（トーナメント表 {tournaments.length}件／エントリー {doc.entriesList.length}人／MC台本も同じ場所のタブで切替）
              </span>
            </button>
            <button
              type="button"
              className={navCardClass}
              aria-label="セットアップを開く"
              onClick={() => setPage("edit")}
            >
              <span className="text-lg font-black">セットアップ</span>
              <span className="text-sm text-[var(--dim)]">
                最初に決めるだけの項目：スタッフ・ジャッジ名簿／ジャンル・部門マスター／DJ・会場・開始時刻
              </span>
            </button>
          </div>
          <div>
            <h3 className="mb-2 text-base font-black">サークル別ページ</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {doc.circles.slice(0, doc.circleCount).map((_, i) => {
                const color = circleColorAt(i);
                const memberCount = qualifiers.reduce((acc, b) => {
                  const letter = CIRCLE_LETTERS[i] ?? "";
                  const perBlock = circleSectionsForQualifier(doc, b).reduce(
                    (a2, sec) =>
                      a2 +
                      (sec.groups.find((g) => g.label === letter)?.members
                        .length ?? 0),
                    0,
                  );
                  return acc + perBlock;
                }, 0);
                return (
                  <button
                    key={i}
                    type="button"
                    aria-label={`${CIRCLE_LETTERS[i]}サークルのページを開く`}
                    className="flex flex-col gap-1 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3 text-left"
                    style={{ borderTop: `4px solid ${color.bg}` }}
                    onClick={() => {
                      setCircleIdx(i);
                      setPage("circle");
                    }}
                  >
                    <span className="flex items-center gap-2 text-lg font-black">
                      <span
                        className="flex h-8 w-8 items-center justify-center rounded-full text-base font-black [print-color-adjust:exact]"
                        style={{ backgroundColor: color.bg, color: color.ink }}
                      >
                        {CIRCLE_LETTERS[i]}
                      </span>
                      {CIRCLE_LETTERS[i]}サークル
                    </span>
                    <span className="text-sm text-[var(--dim)]">
                      名簿 {memberCount}人
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : page === "sheet" ? (
        <div className="pt-2">
          <DayOfPanel doc={doc} onEventActualStart={setEventActualStart} />
          <Sheet
            doc={doc}
            onToggleDone={toggleDone}
            onActualStart={setBlockActualStart}
          />
          <RosterAppendix doc={doc} />
          <BracketPrintAppendix doc={doc} />
          <p className="no-print mx-auto mt-3 max-w-[820px] text-center text-xs text-[var(--dim)]">
            行の ✓ は進行チェックです。そのまま保存されます。所要の「計算」は設定の自動計算から、「手動」は手動で上書きした時間です。印刷すると進行表→サークル別名簿→トーナメント表の順にA4で出ます。
          </p>
        </div>
      ) : page === "program" ? (
        <div className="flex flex-col gap-5 pt-2">
          <GenreMiniSheets
            doc={doc}
            rows={sheet.rows}
            activeId={activeBlockId}
            onJump={jumpToBlock}
          />
          {/* blocks */}
          <SettingsSection
            step="7"
            title="プログラム"
            description="ブロックを追加・複製して当日の順番を組み立てます。上のジャンル別ミニ進行表で全体の流れと時刻を確認しながら編集できます。"
            collapsible={false}
            open
            onToggle={() => {}}
            className={veryWide ? "col-span-2" : undefined}
          >
            <div className="mb-4 flex flex-wrap items-end gap-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3">
              <div className="w-40 shrink-0">
                <NumInput
                  label="転換時間の一括設定"
                  ariaLabel="転換時間の一括設定（分）"
                  value={bulkGapMin}
                  max={120}
                  suffix="分"
                  onChange={setBulkGapMin}
                />
              </div>
              <button
                type="button"
                className="rounded-md bg-[var(--accent)] px-4 py-2.5 text-base font-black text-[var(--accent-ink)]"
                onClick={() => applyGapToAll(bulkGapMin)}
              >
                全ブロック間に入れる
              </button>
              <button
                type="button"
                className="rounded-md border border-[var(--border)] px-4 py-2.5 text-base font-bold"
                onClick={() => applyGapToAll(0)}
              >
                転換を全て0にする
              </button>
              <p className="w-full text-xs leading-relaxed text-[var(--dim)]">
                最後のブロック以外、全部のブロックの後に同じ転換時間を入れます。各ブロックのカードで個別に変えることもできます。
              </p>
            </div>
            <div className="flex flex-col gap-5">
              {doc.blocks.map((b, i) => (
                <BlockCard
                  key={b.id}
                  doc={doc}
                  block={b}
                  index={i}
                  total={doc.blocks.length}
                  circleCount={doc.circleCount}
                  roster={rosterNames}
                  judgeRoster={judgeRosterNames}
                  judgeMax={doc.judgeMax}
                  genreOptions={genreOptions}
                  divisionOptionsFor={divisionOptionsFor}
                  entryNames={
                    b.kind === "tournament"
                      ? entriesForTournament(doc, b).map((e) => e.name)
                      : []
                  }
                  linkedEntries={linkedEntriesFor(i)}
                  setSize={setSizeFor(b)}
                  domId={`block-card-${b.id}`}
                  active={activeBlockId === b.id}
                  onActivate={() => setActiveBlockId(b.id)}
                  onDuplicate={() => duplicateBlockAt(i)}
                  onDuplicateSet={() => duplicateSetAt(i)}
                  onChange={(nb) => updateBlock(b.id, nb)}
                  onMove={(dir) => moveBlock(i, dir)}
                  onDelete={() => deleteBlock(b.id)}
                />
              ))}
              {doc.blocks.length === 0 ? (
                <p className="rounded-[var(--radius)] border border-dashed border-[var(--border)] p-4 text-center text-sm text-[var(--dim)]">
                  ブロックがありません。下のボタンから追加してください。
                </p>
              ) : null}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {(
                [
                  { label: "＋ 一次予選を追加", kind: "qualifier" as const, round: "一次予選" },
                  { label: "＋ 二次予選を追加", kind: "qualifier" as const, round: "二次予選" },
                  { label: "＋ 1on1（BEST8〜）を追加", kind: "tournament" as const, round: "一次予選" },
                  { label: "＋ ショーケースを追加", kind: "showcase" as const, round: "一次予選" },
                  { label: "＋ 休憩／DJタイムを追加", kind: "break" as const, round: "一次予選" },
                  { label: "＋ 結果発表を追加", kind: "result" as const, round: "一次予選" },
                  { label: "＋ その他を追加", kind: "simple" as const, round: "一次予選" },
                ]
              ).map((item) => (
                <button
                  key={item.label}
                  type="button"
                  aria-label={`ブロック追加 ${item.label.replace("＋ ", "")}`}
                  className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-base font-bold"
                  onClick={() =>
                    update((d) => ({
                      ...d,
                      blocks: [
                        ...d.blocks,
                        newBlock(item.kind, d.circleCount, item.round),
                      ],
                    }))
                  }
                >
                  {item.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="mt-4 w-full rounded-[var(--radius)] bg-[var(--accent)] py-3 text-base font-black text-[var(--accent-ink)]"
              onClick={() => setPage("sheet")}
            >
              進行表を見る
            </button>
          </SettingsSection>
        </div>
      ) : page === "summary" ? (
        <div className="pt-2">
          <SummaryView doc={doc} rows={sheet.rows} endSec={sheet.endSec} totalSec={sheet.totalSec} />
          <p className="no-print mx-auto mt-3 max-w-[820px] text-center text-xs text-[var(--dim)]">
            ジャッジ配布用：このページを印刷すると、基本情報・ジャッジ担当・色分けタイムテーブル・各ブロックの詳細がA4縦で出ます。進行表（シンプル版）は「タイムスケジュール」から印刷できます。
          </p>
        </div>
      ) : page === "brackets" ? (
        <div className="flex flex-col gap-3 pt-2">
          {tournaments.length === 0 ? (
            <div className="rounded-[var(--radius)] border border-dashed border-[var(--border)] p-4 text-center">
              <p className="text-sm text-[var(--dim)]">
                1on1ブロックがまだありません。プログラムタブから追加してください。
              </p>
              <button
                type="button"
                className="mt-2 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--accent-ink)]"
                onClick={() => setPage("program")}
              >
                プログラムへ
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="トーナメント切り替え">
                {tournaments.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    role="tab"
                    aria-selected={activeBracket?.id === b.id}
                    aria-label={`トーナメント表 ${blockTitle(b)}`}
                    className={`rounded-full px-3.5 py-2 text-base font-bold ${
                      activeBracket?.id === b.id
                        ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                        : "border border-[var(--border)] text-[var(--text)]"
                    }`}
                    onClick={() => setBracketId(b.id)}
                  >
                    {blockTitle(b)}
                  </button>
                ))}
              </div>
              {activeBracket ? (
                <>
                  <p className="text-sm text-[var(--dim)]">
                    対戦カードと勝者を入力できます（自動保存）。印刷は進行表ページからまとめて出せます。
                  </p>
                  {bracketCandidates.length > 0 ? (
                    <div>
                      <p className="mb-1.5 text-xs font-bold text-[var(--dim)]">
                        エントリーから名前をタップすると、空いている対戦カードに順番に入ります
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {bracketCandidates.map((e) => (
                          <button
                            key={e.id}
                            type="button"
                            aria-label={`トーナメント表に ${e.name} を入れる`}
                            className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-base font-bold"
                            onClick={() => fillNextBracketSlot(e.name)}
                          >
                            {e.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  <BracketView
                    block={activeBracket}
                    editable
                    candidates={bracketCandidates.map((e) => e.name)}
                    onChange={(nb) => updateBlock(activeBracket.id, nb)}
                  />
                </>
              ) : null}
            </>
          )}
        </div>
      ) : page === "entries" ? (
        <div className="pt-2">
          {doc.entriesList.length === 0 ? (
            <div className="rounded-[var(--radius)] border border-dashed border-[var(--border)] p-4 text-center">
              <p className="text-sm leading-relaxed text-[var(--dim)]">
                エントリーリストがまだ読み込まれていません。セットアップの「エントリーリスト読み込み」からCSVアップロードか貼り付けで取り込んでください。
              </p>
              <button
                type="button"
                className="mt-2 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--accent-ink)]"
                onClick={() => setPage("edit")}
              >
                セットアップへ
              </button>
            </div>
          ) : (
            <>
              <p className="text-sm text-[var(--dim)]">
                全{doc.entriesList.length}人。サークル分けはジャンル＋部門ごとに行い、部門ごとにAから振り直しています。エントリー表でサークルが決まっている人は、その割当をそのまま使います。
              </p>
              {qualifiers.map((b) => (
                <CircleGroups key={b.id} doc={doc} block={b} tone="dark" />
              ))}
              {qualifiers.length === 0 ? (
                <p className="mt-3 text-sm text-[var(--dim)]">
                  予選ブロックがありません。プログラムタブから追加してください。
                </p>
              ) : null}
            </>
          )}
        </div>
      ) : page === "circle" ? (
        <CirclePage doc={doc} circleIdx={circleIdx} />
      ) : page === "mc" ? (
        <div className="flex flex-col gap-4 pt-2">
          <div className="no-print flex flex-col gap-4">
            {speechRecognitionCtor() === null ? (
              <p className="text-xs leading-relaxed text-[var(--dim)]">
                このブラウザは音声入力に対応していないため、テキスト入力のみ使えます（Chromeなど対応ブラウザでは各欄に「音声入力」ボタンが出ます）。
              </p>
            ) : null}
            <section>
              <h3 className="mb-2 text-lg font-black">全体の注意事項</h3>
              <VoiceTextarea
                label="MC用 イベント全体の注意事項"
                rows={4}
                value={doc.mcNotes}
                placeholder="例：撮影は決勝のみOK／水分補給のアナウンスを休憩前に必ず入れる など"
                onChange={(v) => update((d) => ({ ...d, mcNotes: v }))}
              />
            </section>
            <section>
              <h3 className="mb-2 text-lg font-black">
                ブロックごとの台本・注意事項
              </h3>
              <div className="flex flex-col gap-3">
                {sheet.rows.map((row) => {
                  const b = row.block;
                  return (
                    <div
                      key={b.id}
                      className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3"
                    >
                      <p className="mb-2 text-base font-black">
                        <span className="mr-2 tabular-nums text-[var(--amber)]">
                          {clockAt(doc.startTime, row.startSec)}
                        </span>
                        {blockTitle(b)}
                      </p>
                      <div className="mb-2 flex flex-col gap-1">
                        <span className="text-xs font-bold text-[var(--dim)]">
                          MCが言うこと／アナウンス
                        </span>
                        <VoiceTextarea
                          label={`${blockTitle(b)}のMC台本`}
                          rows={3}
                          value={b.mcScript}
                          placeholder="例：それでは一次予選、HOUSE／キッズを始めます。Aサークルの皆さんは…"
                          onChange={(v) =>
                            updateBlock(b.id, { ...b, mcScript: v })
                          }
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-xs font-bold text-[var(--dim)]">
                          このブロックの注意事項
                        </span>
                        <VoiceTextarea
                          label={`${blockTitle(b)}の注意事項`}
                          rows={2}
                          value={b.mcNotes}
                          placeholder="例：ジャッジ紹介を忘れずに／曲が長いので巻き気味で など"
                          onChange={(v) =>
                            updateBlock(b.id, { ...b, mcNotes: v })
                          }
                        />
                      </div>
                    </div>
                  );
                })}
                {sheet.rows.length === 0 ? (
                  <p className="text-sm text-[var(--dim)]">
                    ブロックがありません。プログラムタブから追加してください。
                  </p>
                ) : null}
              </div>
            </section>
          </div>
          <McScriptSheet doc={doc} rows={sheet.rows} />
        </div>
      ) : (
        <div
          className={
            veryWide
              ? "grid min-w-0 grid-cols-2 items-start gap-6 pt-2"
              : "flex min-w-0 flex-col gap-4 pt-2"
          }
        >
          {/* staff roster */}
          <SettingsSection
            step="1"
            title="スタッフ名簿"
            description="スタッフはここで登録します。MC・タイムキーパーの各欄では、ここの名前だけがタップ候補に出ます（自由入力もできます）。"
            collapsible={!wide}
            open={sectionOpen("staff")}
            onToggle={() => toggleSection("staff")}
          >
            <NameRosterList
              names={doc.staffRoster}
              ariaPrefix="スタッフ名簿"
              placeholder="スタッフの名前"
              addLabel="＋ スタッフを追加"
              onChange={(v) => update((d) => ({ ...d, staffRoster: v }))}
            />
          </SettingsSection>

          {/* judge roster (registered separately from staff) */}
          <SettingsSection
            step="2"
            title="ジャッジ名簿"
            description="ジャッジはスタッフとは別の名簿で登録します。サークルのジャッジ欄・1on1のジャッジ欄では、ここの名前だけがタップ候補に出ます。ジャッジは1つの欄で複数名選べます（2〜3名が普通です）。"
            collapsible={!wide}
            open={sectionOpen("judge")}
            onToggle={() => toggleSection("judge")}
          >
            <NameRosterList
              names={doc.judgeRoster}
              ariaPrefix="ジャッジ名簿"
              placeholder="ジャッジの名前"
              addLabel="＋ ジャッジを追加"
              onChange={(v) => update((d) => ({ ...d, judgeRoster: v }))}
            />
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-bold text-[var(--dim)]">
                1つの欄で選べるジャッジの上限
              </span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`ジャッジの上限 ${n}名`}
                  aria-pressed={doc.judgeMax === n}
                  className={`rounded-full px-3.5 py-1.5 text-base font-bold ${
                    doc.judgeMax === n
                      ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                      : "border border-[var(--border)] text-[var(--text)]"
                  }`}
                  onClick={() => update((d) => ({ ...d, judgeMax: n }))}
                >
                  {n}名
                </button>
              ))}
            </div>
          </SettingsSection>

          {/* genre / division masters */}
          <SettingsSection
            step="3"
            title="ジャンル・部門マスター"
            description="このイベントで使うジャンルと部門を登録しておくと、各ブロックの選択肢にこのリストだけが出ます。部門はジャンルによって違うので、下の「ジャンル別の部門」でジャンルごとに決められます（ジャンル別に設定していないジャンルは「共通の部門」を使います）。"
            collapsible={!wide}
            open={sectionOpen("masters")}
            onToggle={() => toggleSection("masters")}
          >
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <MasterListEditor
                title="ジャンル"
                values={doc.genreMaster}
                ariaPrefix="ジャンルマスター"
                placeholder="例：HOUSE"
                addLabel="＋ ジャンルを追加"
                onChange={(v) =>
                  update((d) => {
                    // ジャンル名を変えたら、ジャンル別部門のキーも追従させる。
                    const gd: Record<string, string[]> = {};
                    for (const [key, list] of Object.entries(d.genreDivisions)) {
                      const idx = d.genreMaster.findIndex(
                        (g) => g.trim() === key,
                      );
                      const renamed = idx >= 0 ? (v[idx] ?? "").trim() : "";
                      gd[renamed || key] = list;
                    }
                    return { ...d, genreMaster: v, genreDivisions: gd };
                  })
                }
              />
              <MasterListEditor
                title="部門（共通）"
                values={doc.divisionMaster}
                ariaPrefix="部門マスター"
                placeholder="例：キッズ"
                addLabel="＋ 部門を追加"
                onChange={(v) => update((d) => ({ ...d, divisionMaster: v }))}
              />
            </div>
            <div className="mt-6 flex flex-col gap-4">
              <p className="text-base font-black">ジャンル別の部門</p>
              {masterGenres.map((g) => {
                const own = doc.genreDivisions[g];
                return (
                  <div
                    key={g}
                    className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
                  >
                    {own ? (
                      <>
                        <MasterListEditor
                          title={`${g} の部門`}
                          values={own}
                          ariaPrefix={`${g}の部門`}
                          placeholder="例：OPEN"
                          addLabel="＋ 部門を追加"
                          onChange={(v) =>
                            update((d) => ({
                              ...d,
                              genreDivisions: { ...d.genreDivisions, [g]: v },
                            }))
                          }
                        />
                        <button
                          type="button"
                          aria-label={`${g}の部門を共通に戻す`}
                          className="mt-2 rounded-full border border-[var(--border)] px-3.5 py-1.5 text-base font-bold"
                          onClick={() =>
                            update((d) => {
                              const gd = { ...d.genreDivisions };
                              delete gd[g];
                              return { ...d, genreDivisions: gd };
                            })
                          }
                        >
                          ジャンル別をやめて共通の部門を使う
                        </button>
                      </>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm">
                          <span className="font-black">{g} の部門</span>
                          <span className="text-[var(--dim)]">
                            ：共通の部門を使用中（
                            {divisionsForGenre(doc, g).join("・")}）
                          </span>
                        </p>
                        <button
                          type="button"
                          aria-label={`${g}専用の部門を設定`}
                          className="rounded-full border border-[var(--border)] px-3.5 py-1.5 text-base font-bold"
                          onClick={() =>
                            update((d) => ({
                              ...d,
                              genreDivisions: {
                                ...d.genreDivisions,
                                [g]: [...divisionsForGenre(d, g)],
                              },
                            }))
                          }
                        >
                          このジャンル専用の部門を設定
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
              {masterGenres.length === 0 ? (
                <p className="text-sm text-[var(--dim)]">
                  ジャンルを登録すると、ここでジャンルごとに部門を決められます。
                </p>
              ) : null}
            </div>
          </SettingsSection>

          {/* event meta */}
          <SettingsSection
            step="4"
            title="イベント情報"
            description="イベント名・開催日・会場・開始時刻・MCを入れます。"
            collapsible={!wide}
            open={sectionOpen("meta")}
            onToggle={() => toggleSection("meta")}
          >
            <input
              type="text"
              aria-label="イベント名"
              className="w-full border-b-4 border-[var(--accent)] bg-transparent pb-2 text-3xl font-black text-[var(--text)] placeholder:text-[var(--dim)] sm:text-4xl"
              value={doc.name}
              placeholder="イベント名を入力"
              onChange={(e) => update((d) => ({ ...d, name: e.target.value }))}
            />
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <TextInput
                label="開催日"
                ariaLabel="開催日"
                value={doc.date}
                placeholder="例：2027年1月10日（日）"
                onChange={(v) => update((d) => ({ ...d, date: v }))}
              />
              <TextInput
                label="会場"
                ariaLabel="会場"
                value={doc.venue}
                placeholder="例：○○市民会館 ホール"
                onChange={(v) => update((d) => ({ ...d, venue: v }))}
              />
              <label className="flex flex-col gap-1">
                <span className="text-xs font-bold text-[var(--dim)]">
                  イベント開始時刻
                </span>
                <input
                  type="time"
                  aria-label="イベント開始時刻"
                  className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2.5 text-base font-bold text-[var(--text)] tabular-nums"
                  value={doc.startTime}
                  onChange={(e) =>
                    update((d) => ({ ...d, startTime: e.target.value || "13:00" }))
                  }
                />
              </label>
              <StaffNameField
                label="MC"
                ariaLabel="MCの名前"
                value={doc.mc}
                roster={rosterNames}
                placeholder="MCの名前"
                onChange={(v) => update((d) => ({ ...d, mc: v }))}
              />
            </div>
          </SettingsSection>

          {/* circles & staff */}
          <SettingsSection
            step="5"
            title="サークル＆スタッフ"
            description="DJと会場のサークル数を決めます。ジャッジはここでは固定せず、各ブロックの設定でその都度、ジャッジ名簿からタップで決めます。"
            collapsible={!wide}
            open={sectionOpen("circles")}
            onToggle={() => toggleSection("circles")}
          >

            {/* DJ: not per circle — one for the venue, or one per genre */}
            <div className="mb-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="text-base font-black">DJ</span>
                <span className="text-xs text-[var(--dim)]">
                  DJはサークルごとに変わりません
                </span>
              </div>
              <div
                className="mb-2 flex flex-wrap gap-1.5"
                role="group"
                aria-label="DJの担当方法"
              >
                <button
                  type="button"
                  aria-label="DJの担当方法 会場で1人"
                  aria-pressed={doc.djMode === "venue"}
                  className={`rounded-full px-3.5 py-1.5 text-base font-bold ${
                    doc.djMode === "venue"
                      ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                      : "border border-[var(--border)] text-[var(--text)]"
                  }`}
                  onClick={() => update((d) => ({ ...d, djMode: "venue" }))}
                >
                  会場で1人
                </button>
                <button
                  type="button"
                  aria-label="DJの担当方法 ジャンルごとに変える"
                  aria-pressed={doc.djMode === "genre"}
                  className={`rounded-full px-3.5 py-1.5 text-base font-bold ${
                    doc.djMode === "genre"
                      ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                      : "border border-[var(--border)] text-[var(--text)]"
                  }`}
                  onClick={() => update((d) => ({ ...d, djMode: "genre" }))}
                >
                  ジャンルごとに変える
                </button>
              </div>
              {doc.djMode === "venue" ? (
                <TextInput
                  label="DJ（会場全体・全サークル共通）"
                  ariaLabel="会場全体のDJ"
                  value={doc.venueDj}
                  placeholder="DJ名"
                  onChange={(v) => update((d) => ({ ...d, venueDj: v }))}
                />
              ) : (
                <div className="flex flex-col gap-2">
                  {doc.genreDjs.map((g) => (
                    <div key={g.id} className="flex items-end gap-1.5">
                      <div className="min-w-0 flex-1">
                        <PresetField
                          label="ジャンル"
                          ariaLabel="DJを変えるジャンル"
                          value={g.genre}
                          presets={genreOptions}
                          customPlaceholder="例：WAACK"
                          onChange={(v) =>
                            update((d) => ({
                              ...d,
                              genreDjs: d.genreDjs.map((gg) =>
                                gg.id === g.id ? { ...gg, genre: v } : gg,
                              ),
                            }))
                          }
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <TextInput
                          label="DJ"
                          ariaLabel={`${g.genre.trim() || "ジャンル"}のDJ`}
                          value={g.dj}
                          placeholder="DJ名"
                          onChange={(v) =>
                            update((d) => ({
                              ...d,
                              genreDjs: d.genreDjs.map((gg) =>
                                gg.id === g.id ? { ...gg, dj: v } : gg,
                              ),
                            }))
                          }
                        />
                      </div>
                      <button
                        type="button"
                        aria-label={`${g.genre.trim() || "ジャンル"}のDJ担当を削除`}
                        className="shrink-0 rounded-md border border-[var(--border)] px-2 text-base text-[var(--accent)]"
                        onClick={() =>
                          update((d) => ({
                            ...d,
                            genreDjs: d.genreDjs.filter(
                              (gg) => gg.id !== g.id,
                            ),
                          }))
                        }
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="self-start rounded-full border border-[var(--border)] px-3.5 py-1.5 text-base font-bold"
                    onClick={() =>
                      update((d) => ({
                        ...d,
                        genreDjs: [
                          ...d.genreDjs,
                          { id: uid(), genre: "", dj: "" },
                        ],
                      }))
                    }
                  >
                    ＋ ジャンルを追加
                  </button>
                  <p className="text-xs leading-relaxed text-[var(--dim)]">
                    予選・1on1の各ブロックには、そのジャンルのDJが進行表に表示されます。
                  </p>
                </div>
              )}
            </div>

            <div className="mb-3 flex items-center gap-1.5">
              <span className="text-sm font-bold text-[var(--dim)]">
                会場のサークル数
              </span>
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`サークル数 ${n}`}
                  aria-pressed={doc.circleCount === n}
                  className={`rounded-full px-3.5 py-1.5 text-base font-bold ${
                    doc.circleCount === n
                      ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                      : "border border-[var(--border)] text-[var(--text)]"
                  }`}
                  onClick={() => update((d) => ({ ...d, circleCount: n }))}
                >
                  {n}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {doc.circles.slice(0, doc.circleCount).map((_, i) => {
                const color = circleColorAt(i);
                return (
                  <span
                    key={i}
                    className="flex items-center gap-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base font-black"
                    style={{ borderTop: `4px solid ${color.bg}` }}
                  >
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-full text-sm font-black [print-color-adjust:exact]"
                      style={{ backgroundColor: color.bg, color: color.ink }}
                    >
                      {CIRCLE_LETTERS[i]}
                    </span>
                    サークル{CIRCLE_LETTERS[i]}
                  </span>
                );
              })}
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
              サークルのジャッジはその時その時で変わるので、ここには固定の割り当てはありません。その日のジャッジは「2
              ジャッジ名簿」に登録しておき、実際の担当は各ブロック（予選・1on1）の設定でタップして決めてください。
            </p>
          </SettingsSection>

          {/* entry list import */}
          <SettingsSection
            step="6"
            title="エントリーリスト読み込み"
            description="エントリー表（CSV）を取り込むか、名前一覧を貼り付けるか、名簿の写真を読み取ると、予選ブロックのジャンル／部門に合わせてサークル別名簿が自動でできます。サークル分けはジャンル＋部門ごとで、部門ごとにAから振り直します。形式：1行に1名。「名前,ジャンル,部門」の列があるCSVも読めます（4列目に「サークル」列があれば、その割当を部門の中でそのまま使います）。写真は読み取った候補を確認・修正してから登録します。"
            collapsible={!wide}
            open={sectionOpen("import")}
            onToggle={() => toggleSection("import")}
          >
            <div className="flex flex-col gap-2">
              <label className="flex cursor-pointer items-center justify-center rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm font-bold">
                CSV／テキストファイルを選んで読み込む
                <input
                  type="file"
                  accept=".csv,.txt,text/csv,text/plain"
                  aria-label="エントリーリストのファイルを選ぶ"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    void f.text().then((t) => doImport(t));
                    e.target.value = "";
                  }}
                />
              </label>
              <textarea
                aria-label="エントリーリストの貼り付け"
                className={textareaClass}
                rows={4}
                value={pasteText}
                placeholder={"例：\nタロウ,HOUSE,キッズ\nハナコ,HOUSE,キッズ\nジロウ,HIPHOP,一般"}
                onChange={(e) => setPasteText(e.target.value)}
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--accent-ink)]"
                  onClick={() => doImport(pasteText)}
                >
                  貼り付けを読み込む
                </button>
                {doc.entriesList.length > 0 ? (
                  <>
                    <span className="text-sm font-bold">
                      読み込み済み {doc.entriesList.length}人
                    </span>
                    <button
                      type="button"
                      aria-label="エントリーリストを全て消す"
                      className="rounded-md border border-[var(--border)] px-3.5 py-2 text-base font-bold text-[var(--accent)]"
                      onClick={() =>
                        update((d) => ({ ...d, entriesList: [] }))
                      }
                    >
                      全て消す
                    </button>
                    <button
                      type="button"
                      className="rounded-md border border-[var(--border)] px-3.5 py-2 text-base font-bold"
                      onClick={() => setPage("entries")}
                    >
                      名簿を見る（エントリー者タブ）
                    </button>
                  </>
                ) : null}
              </div>
              {importMsg ? (
                <p className="text-sm text-[var(--amber)]" role="status">
                  {importMsg}
                </p>
              ) : null}
              <div className="border-t border-[var(--border)] pt-3">
                <p className="mb-2 text-base font-black">写真から読み込む</p>
                <label className="flex cursor-pointer items-center justify-center rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm font-bold">
                  {photoBusy
                    ? "写真を読み取り中…"
                    : "エントリー表・名簿の写真を選ぶ（JPEG／PNG）"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png"
                    aria-label="エントリー表・名簿の写真を選ぶ"
                    className="sr-only"
                    disabled={photoBusy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void onPhotoFile(f);
                      e.target.value = "";
                    }}
                  />
                </label>
                {photoMsg ? (
                  <p className="mt-2 text-sm text-[var(--amber)]" role="status">
                    {photoMsg}
                  </p>
                ) : null}
                {photoCandidates ? (
                  <div className="mt-3 flex flex-col gap-2">
                    {photoCandidates.map((c, i) => (
                      <div key={i} className="flex flex-wrap items-center gap-2">
                        <input
                          aria-label={`候補${i + 1}の名前`}
                          className="min-w-32 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2 text-base"
                          value={c.name}
                          placeholder="名前"
                          onChange={(e) =>
                            setPhotoCandidates((prev) =>
                              prev
                                ? prev.map((x, xi) =>
                                    xi === i
                                      ? { ...x, name: e.target.value }
                                      : x,
                                  )
                                : prev,
                            )
                          }
                        />
                        <input
                          aria-label={`候補${i + 1}のジャンル`}
                          className="w-28 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2 text-base"
                          value={c.genre}
                          placeholder="ジャンル"
                          onChange={(e) =>
                            setPhotoCandidates((prev) =>
                              prev
                                ? prev.map((x, xi) =>
                                    xi === i
                                      ? { ...x, genre: e.target.value }
                                      : x,
                                  )
                                : prev,
                            )
                          }
                        />
                        <input
                          aria-label={`候補${i + 1}の部門`}
                          className="w-28 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2 text-base"
                          value={c.division}
                          placeholder="部門"
                          onChange={(e) =>
                            setPhotoCandidates((prev) =>
                              prev
                                ? prev.map((x, xi) =>
                                    xi === i
                                      ? { ...x, division: e.target.value }
                                      : x,
                                  )
                                : prev,
                            )
                          }
                        />
                        <button
                          type="button"
                          aria-label={`候補${i + 1}（${c.name || "名前なし"}）を削除`}
                          className="rounded-md border border-[var(--border)] px-3 py-2 text-sm font-bold text-[var(--accent)]"
                          onClick={() =>
                            setPhotoCandidates((prev) =>
                              prev
                                ? prev.filter((_, xi) => xi !== i)
                                : prev,
                            )
                          }
                        >
                          削除
                        </button>
                      </div>
                    ))}
                    <div className="mt-1 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="rounded-md bg-[var(--accent)] px-4 py-2.5 text-base font-black text-[var(--accent-ink)]"
                        onClick={confirmPhotoImport}
                      >
                        この内容で登録する
                      </button>
                      <button
                        type="button"
                        className="rounded-md border border-[var(--border)] px-4 py-2.5 text-base font-bold"
                        onClick={() => {
                          setPhotoCandidates(null);
                          setPhotoMsg("");
                        }}
                      >
                        キャンセル
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </SettingsSection>
        </div>
      )} 
    </div>
  );
}

/**
 * Genre-grouped mini run sheets for the program tab: each genre
 * (HOUSE / FREESTYLE / …) gets its own panel listing that genre's
 * blocks in schedule order — predicted start time, kind colour band and
 * a solid kind badge (予選／ショーケース／休憩／1on1…) — so it is obvious
 * at a glance what each block is. Tapping a row jumps to its editor
 * card; the block being edited is outlined and badged 「編集中」.
 * Blocks without a genre sit in a final 共通 panel. Derived from
 * buildSheet rows, so times update live with every edit.
 */
function GenreMiniSheets({
  doc,
  rows,
  activeId,
  onJump,
}: {
  doc: EventDoc;
  rows: SheetRows;
  activeId: string | null;
  onJump: (id: string) => void;
}) {
  type Row = SheetRows[number];
  const COMMON = "\u0000common";
  const byKey = new Map<string, Row[]>();
  for (const row of rows) {
    const b = row.block;
    const g = "genre" in b ? b.genre.trim() : "";
    const key = g || COMMON;
    const list = byKey.get(key);
    if (list) list.push(row);
    else byKey.set(key, [row]);
  }
  const orderedKeys: string[] = [];
  for (const g of doc.genreMaster) {
    const t = g.trim();
    if (t && byKey.has(t) && !orderedKeys.includes(t)) orderedKeys.push(t);
  }
  for (const key of byKey.keys()) {
    if (key !== COMMON && !orderedKeys.includes(key)) orderedKeys.push(key);
  }
  if (byKey.has(COMMON)) orderedKeys.push(COMMON);

  const badgeText = (b: Block): string => {
    switch (b.kind) {
      case "qualifier":
        return b.round.trim() || "予選";
      case "tournament":
        return "1on1";
      case "showcase":
        return "ショーケース";
      case "break":
        return "休憩・DJ";
      case "result":
        return "結果発表";
      case "simple":
        return "その他";
    }
  };

  if (rows.length === 0) return null;
  return (
    <section aria-label="ジャンル別ミニ進行表">
      <h3 className="mb-2 text-xl font-black">
        ジャンル別ミニ進行表
        <span className="ml-2 text-sm font-bold text-[var(--dim)]">
          行をタップするとそのブロックの編集へ移動します
        </span>
      </h3>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {orderedKeys.map((key) => {
          const list = byKey.get(key) ?? [];
          const total = list.reduce((a, r) => a + r.durationSec, 0);
          const genreDj =
            key !== COMMON && doc.djMode === "genre"
              ? doc.genreDjs.find((g) => g.genre.trim() === key)?.dj.trim()
              : "";
          return (
            <div
              key={key}
              className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-2)]"
            >
              <p className="flex flex-wrap items-baseline gap-x-3 border-b border-[var(--border)] px-3.5 py-2.5">
                <span className="text-xl font-black">
                  {key === COMMON ? "共通（ジャンルなし）" : key}
                </span>
                <span className="text-sm font-bold text-[var(--dim)]">
                  {list.length}ブロック・合計 {fmtDur(total)}
                </span>
                {genreDj ? (
                  <span className="text-sm font-bold text-[var(--dim)]">
                    DJ：{genreDj}
                  </span>
                ) : null}
              </p>
              <div className="flex flex-col">
                {list.map((row) => {
                  const b = row.block;
                  const pal = kindPalette(b);
                  const active = b.id === activeId;
                  const runMethod =
                    b.kind === "qualifier" || b.kind === "tournament"
                      ? blockRunMethod(doc, b)
                      : null;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      aria-label={`${blockTitle(b)}の編集へ移動`}
                      aria-current={active || undefined}
                      className={`flex items-stretch gap-2.5 px-3 py-2 text-left ${
                        active
                          ? "outline-2 outline-[var(--accent)] [outline-style:solid]"
                          : ""
                      }`}
                      style={{
                        borderLeft: `6px solid ${pal.band}`,
                        backgroundColor: active ? pal.editor : undefined,
                      }}
                      onClick={() => onJump(b.id)}
                    >
                      <span className="flex w-[4.7rem] shrink-0 flex-col">
                        <span className="text-lg font-black leading-tight tabular-nums">
                          {clockAt(doc.startTime, row.startSec)}
                          {row.anchored ? "" : "頃"}
                        </span>
                        <span className="text-xs font-bold tabular-nums text-[var(--dim)]">
                          {fmtDur(row.durationSec)}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="rounded px-2 py-0.5 text-sm font-black text-white [print-color-adjust:exact]"
                            style={{ backgroundColor: pal.band }}
                          >
                            {badgeText(b)}
                          </span>
                          {active ? (
                            <span className="rounded bg-[var(--accent)] px-2 py-0.5 text-sm font-black text-white">
                              編集中
                            </span>
                          ) : null}
                          {b.done ? (
                            <span className="text-sm font-black text-[var(--ok)]">
                              ✓ 完了
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-0.5 block truncate text-base font-black leading-snug">
                          {blockTitle(b)}
                        </span>
                        {runMethod ? (
                          <span className="mt-1 block whitespace-pre-line rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-base font-bold leading-snug">
                            <span
                              className="font-black"
                              style={{ color: pal.band }}
                            >
                              回し方　
                            </span>
                            {runMethod}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/**
 * One-page summary view (StyleFlavor-style event page, for handing to
 * judges): 基本情報 → ジャッジ担当早見 → colour-coded timetable →
 * per-block details, all on one A4-portrait printable sheet. Big type,
 * solid kind colours with print-color-adjust so the colours survive
 * printing, and the details section starts on a fresh page with each
 * block kept whole. The simple run sheet (進行表) is a separate,
 * unchanged page — this view never replaces it.
 */
function SummaryView({
  doc,
  rows,
  endSec,
  totalSec,
}: {
  doc: EventDoc;
  rows: SheetRows;
  endSec: number;
  totalSec: number;
}) {
  const genreDjRows = doc.genreDjs.filter((g) => g.genre.trim() || g.dj.trim());
  const usedGenres: string[] = [];
  const usedDivisions: string[] = [];
  for (const b of doc.blocks) {
    if ("genre" in b) {
      const g = b.genre.trim();
      if (g && !usedGenres.includes(g)) usedGenres.push(g);
      const d = b.division.trim();
      if (d && !usedDivisions.includes(d)) usedDivisions.push(d);
    }
  }
  const judgeNames = doc.judgeRoster.map((s) => s.trim()).filter((s) => s);
  const judgeTextFor = (b: Block): string => {
    if (b.kind === "qualifier") return nameListLabel(b.judges);
    if (b.kind === "tournament") {
      const parts: string[] = [];
      b.earlyCircleJudges
        .slice(0, Math.max(1, Math.min(4, b.circlesUsed)))
        .forEach((list, i) => {
          const label = nameListLabel(list);
          if (label) parts.push(`${CIRCLE_LETTERS[i]}：${label}`);
        });
      const single = nameListLabel(b.singleJudges);
      if (single) parts.push(`1サークル：${single}`);
      return parts.join(" ／ ");
    }
    return "";
  };
  const assignments = rows
    .map((row) => ({ row, judges: judgeTextFor(row.block) }))
    .filter((a) => a.judges);
  const sectionHead = (text: string) => (
    <h3 className="mt-6 border-b-[3px] border-[var(--ink)] pb-1.5 text-2xl font-black">
      {text}
    </h3>
  );
  return (
    <div className="print-sheet mx-auto w-full max-w-[820px] rounded-sm bg-[var(--paper)] px-5 py-6 text-[var(--ink)] shadow-2xl [color-scheme:light] sm:px-8 sm:py-8">
      <p className="text-sm font-black tracking-[0.25em] text-[var(--accent)]">
        イベントまとめ（ジャッジ配布用）
      </p>
      <h2 className="mt-1 text-4xl font-black leading-tight">
        {doc.name.trim() || "（イベント名 未入力）"}
      </h2>
      <p className="mt-2 border-b-4 border-[var(--ink)] pb-3 text-lg font-bold">
        {doc.date.trim() ? `${doc.date}　` : ""}
        {doc.venue.trim() ? `${doc.venue}　` : ""}
        開始 {doc.startTime} ／ 終了予定 {clockAt(doc.startTime, endSec)}（合計{" "}
        {fmtDurJa(totalSec)}）
      </p>

      {sectionHead("基本情報")}
      <dl className="mt-3 flex flex-col gap-2 text-lg leading-relaxed">
        <div className="flex gap-2">
          <dt className="w-36 shrink-0 font-black">ジャンル</dt>
          <dd>{usedGenres.length > 0 ? usedGenres.join("／") : "—"}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="w-36 shrink-0 font-black">部門</dt>
          <dd>{usedDivisions.length > 0 ? usedDivisions.join("／") : "—"}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="w-36 shrink-0 font-black">ジャッジ</dt>
          <dd className="font-bold">
            {judgeNames.length > 0 ? judgeNames.join("・") : "—"}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="w-36 shrink-0 font-black">MC</dt>
          <dd>{doc.mc.trim() || "—"}</dd>
        </div>
        {doc.djMode === "venue" ? (
          <div className="flex gap-2">
            <dt className="w-36 shrink-0 font-black">DJ</dt>
            <dd>{doc.venueDj.trim() || "—"}</dd>
          </div>
        ) : (
          genreDjRows.map((g) => (
            <div key={g.id} className="flex gap-2">
              <dt className="w-36 shrink-0 font-black">
                DJ（{g.genre.trim() || "—"}）
              </dt>
              <dd>{g.dj.trim() || "—"}</dd>
            </div>
          ))
        )}
      </dl>

      {sectionHead("ジャッジ担当早見")}
      {assignments.length > 0 ? (
        <div className="mt-2">
          {assignments.map(({ row, judges }) => {
            const b = row.block;
            const pal = kindPalette(b);
            return (
              <div
                key={b.id}
                className="flex items-baseline gap-3 border-b border-[var(--paper-border)] py-2 [break-inside:avoid]"
                style={{ borderLeft: `6px solid ${pal.band}` }}
              >
                <span className="w-20 shrink-0 pl-2 text-xl font-black tabular-nums">
                  {clockAt(doc.startTime, row.startSec)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-black leading-snug">
                    {blockTitle(b)}
                  </span>
                  <span className="block text-lg font-bold">{judges}</span>
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="mt-2 text-lg text-[var(--ink-dim)]">
          ジャッジの担当はまだ決まっていません（プログラムの各ブロックで選べます）。
        </p>
      )}

      {sectionHead("タイムテーブル")}
      <div className="mt-2">
        {rows.map((row) => {
          const b = row.block;
          const pal = kindPalette(b);
          return (
            <Fragment key={b.id}>
              <div
                className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2 [break-inside:avoid] [print-color-adjust:exact]"
                style={{
                  borderLeft: `8px solid ${pal.band}`,
                  backgroundColor: pal.sheet,
                }}
              >
                <span className="w-20 shrink-0 pl-2.5 text-xl font-black tabular-nums">
                  {clockAt(doc.startTime, row.startSec)}
                </span>
                <span
                  className="shrink-0 rounded px-2 py-1 text-sm font-black text-white [print-color-adjust:exact]"
                  style={{ backgroundColor: pal.band }}
                >
                  {KIND_BADGE[b.kind]}
                </span>
                <span className="min-w-0 flex-1 basis-32 text-lg font-black leading-snug">
                  {blockTitle(b)}
                </span>
                <span className="ml-auto shrink-0 pr-2.5 text-base font-bold tabular-nums text-[var(--ink-dim)]">
                  {fmtDur(row.durationSec)}／累計 {fmtDur(row.endSec)}
                </span>
              </div>
              {b.gapAfterMin > 0 ? (
                <div className="py-1 pl-24 text-sm font-bold text-[var(--ink-dim)] [break-inside:avoid]">
                  転換 {b.gapAfterMin}分
                </div>
              ) : null}
            </Fragment>
          );
        })}
        {rows.length === 0 ? (
          <p className="text-lg text-[var(--ink-dim)]">
            ブロックがまだありません。
          </p>
        ) : null}
      </div>

      <div className="[break-before:page]">
        {sectionHead("各ブロックの詳細")}
        <div className="mt-3 flex flex-col gap-4">
          {rows.map((row) => {
            const b = row.block;
            const pal = kindPalette(b);
            const judges = judgeTextFor(b);
            const tks = blockTimekeepers(b);
            const dj = djForBlock(doc, b);
            const detail = blockDetail(doc, b);
            const runMethod =
              b.kind === "qualifier" || b.kind === "tournament"
                ? blockRunMethod(doc, b)
                : null;
            return (
              <article
                key={b.id}
                className="overflow-hidden rounded border border-[var(--paper-border)] [break-inside:avoid]"
              >
                <header
                  className="flex flex-wrap items-center gap-2 px-3.5 py-2 [print-color-adjust:exact]"
                  style={{ backgroundColor: pal.sheet }}
                >
                  <span
                    className="rounded px-2 py-0.5 text-sm font-black text-white [print-color-adjust:exact]"
                    style={{ backgroundColor: pal.band }}
                  >
                    {KIND_BADGE[b.kind]}
                  </span>
                  <span className="text-xl font-black tabular-nums">
                    {clockAt(doc.startTime, row.startSec)}〜
                    {clockAt(doc.startTime, row.endSec)}
                  </span>
                  <span className="min-w-0 flex-1 basis-52 text-xl font-black leading-snug">
                    {blockTitle(b)}
                  </span>
                  <span className="text-base font-bold tabular-nums">
                    {fmtDur(row.durationSec)}
                  </span>
                </header>
                <div className="flex flex-col gap-1 px-3.5 py-2.5 text-lg leading-relaxed">
                  {runMethod ? (
                    <div
                      className="mb-1 rounded border-2 px-3 py-2 [break-inside:avoid] [print-color-adjust:exact]"
                      style={{
                        borderColor: pal.band,
                        backgroundColor: pal.sheet,
                      }}
                    >
                      <p
                        className="text-xl font-black"
                        style={{ color: pal.band }}
                      >
                        回し方
                      </p>
                      <p className="whitespace-pre-line text-xl font-bold leading-relaxed">
                        {runMethod}
                      </p>
                    </div>
                  ) : null}
                  {detail ? <p>{detail}</p> : null}
                  {judges ? (
                    <p>
                      <span className="font-black">ジャッジ：</span>
                      <span className="font-bold">{judges}</span>
                    </p>
                  ) : null}
                  {tks.length > 0 ? (
                    <p>
                      <span className="font-black">タイムキーパー：</span>
                      {tks.join("・")}
                    </p>
                  ) : null}
                  {dj ? (
                    <p>
                      <span className="font-black">DJ：</span>
                      {dj}
                    </p>
                  ) : null}
                  {b.kind === "showcase" && b.parts.length > 0 ? (
                    <div className="mt-1">
                      {b.parts.map((part, pi) => (
                        <div key={pi} className="mt-1.5">
                          {part.title.trim() ? (
                            <p className="font-black">【{part.title.trim()}】</p>
                          ) : null}
                          <ol className="pl-1">
                            {part.acts.map((act, ai) => (
                              <li key={ai}>
                                {circledNumber(ai + 1)} {act.name}
                              </li>
                            ))}
                          </ol>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** One circle's own page: judge, roster group, and the running order. */
function CirclePage({
  doc,
  circleIdx,
}: {
  doc: EventDoc;
  circleIdx: number;
}) {
  const color = circleColorAt(circleIdx);
  const letter = CIRCLE_LETTERS[circleIdx] ?? `${circleIdx + 1}`;
  const qualifiers = doc.blocks.filter(
    (b): b is QualifierBlock => b.kind === "qualifier",
  );
  const tournaments = doc.blocks.filter(
    (b): b is TournamentBlock => b.kind === "tournament",
  );
  return (
    <div className="flex flex-col gap-5 pt-2">
      <div
        className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
        style={{ borderTop: `5px solid ${color.bg}` }}
      >
        <p className="flex items-center gap-2 text-2xl font-black">
          <span
            className="flex h-10 w-10 items-center justify-center rounded-full text-lg font-black [print-color-adjust:exact]"
            style={{ backgroundColor: color.bg, color: color.ink }}
          >
            {letter}
          </span>
          {letter}サークル
        </p>
        {qualifiers
          .filter((b) => b.judges.some((j) => j.trim()))
          .map((b) => (
            <p key={b.id} className="mt-1 text-sm text-[var(--dim)]">
              {blockTitle(b)}のジャッジ：{nameListLabel(b.judges)}
            </p>
          ))}
        {tournaments
          .filter(
            (b) =>
              hasEarlierParallelRounds(b) &&
              (b.earlyCircleJudges[circleIdx] ?? []).some((j) => j.trim()),
          )
          .map((b) => (
            <p key={b.id} className="mt-1 text-sm text-[var(--dim)]">
              {blockTitle(b)}（同時進行ラウンド）のジャッジ：
              {nameListLabel(b.earlyCircleJudges[circleIdx] ?? [])}
            </p>
          ))}
        {tournaments
          .filter(
            (b) =>
              b.singleFromRound !== "NONE" &&
              b.singleJudges.some((j) => j.trim()),
          )
          .map((b) => (
            <p key={b.id} className="mt-1 text-sm text-[var(--dim)]">
              {blockTitle(b)}（1サークル）のジャッジ：
              {nameListLabel(b.singleJudges)}
            </p>
          ))}
      </div>

      <section>
        <h3 className="mb-2 text-lg font-black">このサークルの名簿</h3>
        {doc.entriesList.length === 0 ? (
          <p className="text-sm text-[var(--dim)]">
            エントリーリストがまだ読み込まれていません（セットアップから取り込めます）。
          </p>
        ) : (
          qualifiers.flatMap((b) => {
            const sections = circleSectionsForQualifier(doc, b);
            if (sections.length === 0) {
              return [
                <div
                  key={b.id}
                  className="mb-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3"
                >
                  <p className="text-base font-black">{blockTitle(b)}</p>
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    このサークルの割り当てはありません。
                  </p>
                </div>,
              ];
            }
            // サークルはジャンル＋部門ごとにAから振り直すので、この
            // ページの文字と一致するサークルを部門ごとに拾う。
            return sections.map((sec) => {
              const mine = sec.groups.find((g) => g.label === letter);
              const heading = sec.label
                ? `${blockTitle(b)}（${sec.label}）`
                : blockTitle(b);
              return (
                <div
                  key={`${b.id}\n${sec.genre}\n${sec.division}`}
                  className="mb-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3"
                >
                  <p className="text-base font-black">
                    {heading}
                    <span className="ml-2 text-sm font-bold text-[var(--dim)]">
                      {mine ? `${mine.members.length}人` : "—"}
                    </span>
                  </p>
                  {mine && mine.members.length > 0 ? (
                    <ol className="mt-1 list-decimal pl-5 text-base leading-relaxed">
                      {mine.members.map((m) => (
                        <li key={m.id}>{m.name}</li>
                      ))}
                    </ol>
                  ) : (
                    <p className="mt-1 text-sm text-[var(--dim)]">
                      このサークルの割り当てはありません。
                    </p>
                  )}
                </div>
              );
            });
          })
        )}
        {qualifiers.length === 0 ? (
          <p className="text-sm text-[var(--dim)]">予選ブロックがありません。</p>
        ) : null}
      </section>
    </div>
  );
}

/** Printable MC script sheet (follows the run-sheet order). */
function McScriptSheet({
  doc,
  rows,
}: {
  doc: EventDoc;
  rows: ReturnType<typeof buildSheet>["rows"];
}) {
  return (
    <div className="print-sheet mx-auto w-full max-w-[820px] rounded-sm bg-[var(--paper)] px-4 py-5 text-[var(--ink)] shadow-2xl [color-scheme:light] sm:px-8 sm:py-7">
      <p className="text-xs font-black tracking-[0.3em] text-[var(--accent)]">
        MC台本・注意事項
      </p>
      <h3 className="mt-1 text-3xl font-black leading-tight">
        {doc.name.trim() || "（イベント名 未入力）"}
      </h3>
      <p className="mt-2 border-b-4 border-[var(--ink)] pb-3 text-sm font-bold">
        MC：{doc.mc.trim() || "—"}
        {doc.date.trim() ? `　${doc.date}` : ""}
        {doc.venue.trim() ? `　${doc.venue}` : ""}　開始 {doc.startTime}
      </p>
      {doc.mcNotes.trim() ? (
        <div className="mt-3 border-b border-[var(--paper-border)] pb-3">
          <p className="text-sm font-black">全体の注意事項</p>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">
            {doc.mcNotes}
          </p>
        </div>
      ) : null}
      <div className="mt-2">
        {rows.map((row) => {
          const b = row.block;
          return (
            <div
              key={b.id}
              className="border-b border-[var(--paper-border)] py-2.5"
            >
              <p className="flex flex-wrap items-baseline gap-2">
                <span className="text-lg font-black tabular-nums">
                  {clockAt(doc.startTime, row.startSec)}頃
                </span>
                <span className="text-xs font-bold tabular-nums text-[var(--ink-dim)]">
                  開始+{fmtDur(row.startSec)}
                </span>
                <span className="font-black">{blockTitle(b)}</span>
              </p>
              {b.mcScript.trim() ? (
                <p className="mt-1 whitespace-pre-wrap pl-1 text-sm leading-relaxed">
                  {b.mcScript}
                </p>
              ) : (
                <p className="mt-1 pl-1 text-sm text-[var(--ink-dim)]">
                  （台本未入力）
                </p>
              )}
              {b.mcNotes.trim() ? (
                <p className="mt-1 whitespace-pre-wrap pl-1 text-sm leading-relaxed text-[var(--accent)]">
                  注意：{b.mcNotes}
                </p>
              ) : null}
            </div>
          );
        })}
        {rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--ink-dim)]">
            ブロックがありません。
          </p>
        ) : null}
      </div>
    </div>
  );
}

// ---------- event list screen ----------

// ---------- ポスター写真からのイベント作成 ----------

const POSTER_KIND_OPTIONS: { value: PosterKind; label: string }[] = [
  { value: "qualifier", label: "予選" },
  { value: "tournament", label: "1on1（ベスト8・決勝など）" },
  { value: "showcase", label: "ショーケース" },
  { value: "break", label: "休憩" },
  { value: "result", label: "結果発表・表彰" },
  { value: "simple", label: "その他" },
];

interface PosterDraftRow {
  start: string;
  end: string;
  title: string;
  note: string;
  kind: PosterKind;
}

interface PosterDraft {
  eventName: string;
  dateText: string;
  gatherTime: string;
  startTime: string;
  endTime: string;
  rows: PosterDraftRow[];
  parts: { title: string; startTime: string; actsText: string }[];
  noticesText: string;
}

function PosterImportPanel({
  onCreate,
  creating,
}: {
  onCreate: (doc: EventDoc) => void;
  creating: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [draft, setDraft] = useState<PosterDraft | null>(null);

  const onPhoto = async (f: File) => {
    setMsg("");
    if (f.type !== "image/jpeg" && f.type !== "image/png") {
      setMsg("写真はJPEGまたはPNG形式のものを使ってください。");
      return;
    }
    setBusy(true);
    try {
      const { dataBase64, mimeType } = await fileToBase64(f);
      const res = await api.readPosterPhoto({ dataBase64, mimeType });
      if (!res.eventName.trim() && res.rows.length === 0) {
        setMsg(
          "写真から読み取れませんでした。ポスター全体がはっきり写った写真で試してください。",
        );
        setDraft(null);
        return;
      }
      setDraft({
        eventName: res.eventName,
        dateText: res.dateText,
        gatherTime: res.gatherTime,
        startTime: res.startTime,
        endTime: res.endTime,
        rows: res.rows.map((r) => ({
          start: r.start,
          end: r.end,
          title: r.title,
          note: r.note,
          kind: classifyPosterRow(r.title),
        })),
        parts: res.showcaseParts.map((p) => ({
          title: p.title,
          startTime: p.startTime,
          actsText: p.acts.join("\n"),
        })),
        noticesText: res.notices.join("\n"),
      });
    } catch {
      setMsg(
        "写真の読み取りに失敗しました。通信状態を確認して、もう一度お試しください。",
      );
    } finally {
      setBusy(false);
    }
  };

  const setRow = (i: number, row: PosterDraftRow) =>
    setDraft((d) =>
      d ? { ...d, rows: d.rows.map((r, ri) => (ri === i ? row : r)) } : d,
    );

  const confirm = () => {
    if (!draft) return;
    const data: PosterData = {
      eventName: draft.eventName,
      dateText: draft.dateText,
      gatherTime: draft.gatherTime,
      startTime: draft.startTime,
      endTime: draft.endTime,
      rows: draft.rows.map((r) => ({
        start: r.start,
        end: r.end,
        title: r.title,
        note: r.note,
      })),
      showcaseParts: draft.parts.map((p) => ({
        title: p.title,
        startTime: p.startTime,
        acts: p.actsText
          .split(/\r?\n/)
          .map((a) => a.trim())
          .filter((a) => a),
      })),
      notices: draft.noticesText
        .split(/\r?\n/)
        .map((n) => n.trim())
        .filter((n) => n),
    };
    onCreate(buildDocFromPoster(data, draft.rows.map((r) => r.kind)));
  };

  const inputCls =
    "w-full min-w-0 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2 text-base text-[var(--text)]";

  return (
    <div className="mt-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
      <p className="text-lg font-black">ポスター写真から作る</p>
      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
        当日案内ポスターの写真を選ぶと、イベント名・日付・タイムスケジュール・ショーケース出演順・注意事項を読み取ります。読み取り結果は下で確認・修正してからイベントを作成します。
      </p>
      <label className="mt-3 flex cursor-pointer items-center justify-center rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-base font-black">
        {busy ? "ポスターを読み取り中…" : "ポスターの写真を選ぶ（JPEG／PNG）"}
        <input
          type="file"
          accept="image/jpeg,image/png"
          aria-label="ポスターの写真を選ぶ"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onPhoto(f);
            e.target.value = "";
          }}
        />
      </label>
      {msg ? (
        <p className="mt-2 text-sm text-[var(--amber)]" role="status">
          {msg}
        </p>
      ) : null}

      {draft ? (
        <div className="mt-4 flex flex-col gap-4 border-t border-[var(--border)] pt-4">
          <p className="text-base font-black">
            読み取り結果（直してから作成してください）
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-bold text-[var(--dim)]">
                イベント名
              </span>
              <input
                aria-label="ポスター読み取り：イベント名"
                className={inputCls}
                value={draft.eventName}
                onChange={(e) =>
                  setDraft({ ...draft, eventName: e.target.value })
                }
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-bold text-[var(--dim)]">開催日</span>
              <input
                aria-label="ポスター読み取り：開催日"
                className={inputCls}
                value={draft.dateText}
                onChange={(e) =>
                  setDraft({ ...draft, dateText: e.target.value })
                }
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-bold text-[var(--dim)]">
                集合完了
              </span>
              <input
                aria-label="ポスター読み取り：集合完了時刻"
                className={inputCls}
                value={draft.gatherTime}
                placeholder="例：13:45"
                onChange={(e) =>
                  setDraft({ ...draft, gatherTime: e.target.value })
                }
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-bold text-[var(--dim)]">開始</span>
              <input
                aria-label="ポスター読み取り：開始時刻"
                className={inputCls}
                value={draft.startTime}
                placeholder="例：14:00"
                onChange={(e) =>
                  setDraft({ ...draft, startTime: e.target.value })
                }
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-bold text-[var(--dim)]">
                完全退館
              </span>
              <input
                aria-label="ポスター読み取り：終了時刻"
                className={inputCls}
                value={draft.endTime}
                placeholder="例：19:00"
                onChange={(e) =>
                  setDraft({ ...draft, endTime: e.target.value })
                }
              />
            </label>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-base font-black">
              タイムスケジュール（{draft.rows.length}件）
            </p>
            {draft.rows.map((row, i) => (
              <div
                key={i}
                className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-2.5"
              >
                <div className="flex items-center gap-1.5">
                  <input
                    aria-label={`スケジュール${i + 1}の開始時刻`}
                    className="w-[4.6rem] shrink-0 rounded-md border border-[var(--border)] bg-[var(--surface)] px-1.5 py-2 text-center text-sm font-bold tabular-nums"
                    value={row.start}
                    placeholder="13:30"
                    onChange={(e) => setRow(i, { ...row, start: e.target.value })}
                  />
                  <span className="text-sm text-[var(--dim)]">〜</span>
                  <input
                    aria-label={`スケジュール${i + 1}の終了時刻`}
                    className="w-[4.6rem] shrink-0 rounded-md border border-[var(--border)] bg-[var(--surface)] px-1.5 py-2 text-center text-sm font-bold tabular-nums"
                    value={row.end}
                    placeholder="14:00"
                    onChange={(e) => setRow(i, { ...row, end: e.target.value })}
                  />
                  <select
                    aria-label={`スケジュール${i + 1}の種別`}
                    className="min-w-0 flex-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-2 text-sm font-bold"
                    value={row.kind}
                    onChange={(e) =>
                      setRow(i, { ...row, kind: e.target.value as PosterKind })
                    }
                  >
                    {POSTER_KIND_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label={`スケジュール${i + 1}「${row.title}」を削除`}
                    className="shrink-0 rounded-md border border-[var(--border)] px-2 py-2 text-sm font-bold text-[var(--accent)]"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        rows: draft.rows.filter((_, ri) => ri !== i),
                      })
                    }
                  >
                    ✕
                  </button>
                </div>
                <input
                  aria-label={`スケジュール${i + 1}の項目名`}
                  className="mt-2 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-base font-bold"
                  value={row.title}
                  placeholder="項目名"
                  onChange={(e) => setRow(i, { ...row, title: e.target.value })}
                />
                <input
                  aria-label={`スケジュール${i + 1}の補足`}
                  className="mt-1.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-sm"
                  value={row.note}
                  placeholder="補足（部門・形式など）"
                  onChange={(e) => setRow(i, { ...row, note: e.target.value })}
                />
              </div>
            ))}
            <button
              type="button"
              className="self-start rounded-full border border-[var(--border)] px-3.5 py-1.5 text-sm font-bold"
              onClick={() =>
                setDraft({
                  ...draft,
                  rows: [
                    ...draft.rows,
                    { start: "", end: "", title: "", note: "", kind: "simple" },
                  ],
                })
              }
            >
              ＋ 行を追加
            </button>
          </div>

          {draft.parts.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="text-base font-black">ショーケース出演順</p>
              {draft.parts.map((part, pi) => (
                <div
                  key={pi}
                  className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-2.5"
                >
                  <div className="flex items-center gap-2">
                    <input
                      aria-label={`ショーケース部の名前 ${pi + 1}`}
                      className="min-w-0 flex-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-base font-black"
                      value={part.title}
                      placeholder={`第${pi + 1}部`}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          parts: draft.parts.map((p, i) =>
                            i === pi ? { ...p, title: e.target.value } : p,
                          ),
                        })
                      }
                    />
                    <input
                      aria-label={`ショーケース部 ${pi + 1} の開始予定時刻`}
                      className="w-[5rem] shrink-0 rounded-md border border-[var(--border)] bg-[var(--surface)] px-1.5 py-2 text-center text-sm font-bold tabular-nums"
                      value={part.startTime}
                      placeholder="14:05"
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          parts: draft.parts.map((p, i) =>
                            i === pi ? { ...p, startTime: e.target.value } : p,
                          ),
                        })
                      }
                    />
                  </div>
                  <textarea
                    aria-label={`ショーケース部 ${pi + 1} の演目（1行に1演目）`}
                    className="mt-2 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-base leading-relaxed"
                    rows={Math.max(2, part.actsText.split("\n").length)}
                    value={part.actsText}
                    placeholder="1行に1演目"
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        parts: draft.parts.map((p, i) =>
                          i === pi ? { ...p, actsText: e.target.value } : p,
                        ),
                      })
                    }
                  />
                </div>
              ))}
              <p className="text-xs leading-relaxed text-[var(--dim)]">
                出演順は、スケジュール側で「ショーケース」とした行に部の番号で対応づけて取り込みます（第1部の行には1部の演目、など）。
              </p>
            </div>
          ) : null}

          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold text-[var(--dim)]">
              保護者・参加者向け案内（イベントの注意事項として取り込みます）
            </span>
            <textarea
              aria-label="ポスター読み取り：注意事項"
              className={inputCls}
              rows={4}
              value={draft.noticesText}
              placeholder="1行に1項目"
              onChange={(e) =>
                setDraft({ ...draft, noticesText: e.target.value })
              }
            />
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-md bg-[var(--accent)] px-5 py-3 text-base font-black text-[var(--accent-ink)] disabled:opacity-50"
              disabled={creating}
              onClick={confirm}
            >
              {creating ? "作成中…" : "この内容でイベントを作る"}
            </button>
            <button
              type="button"
              className="rounded-md border border-[var(--border)] px-4 py-3 text-base font-bold"
              onClick={() => setDraft(null)}
            >
              やめる
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const list = useQuery({
    queryKey: ["events"],
    queryFn: () => api.listEvents({}),
  });

  const create = useMutation({
    mutationFn: async () => {
      const d = defaultDoc();
      return await api.createEvent({ name: d.name, doc: JSON.stringify(d) });
    },
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
      setSelectedId(r.id);
    },
  });

  const createFromDoc = useMutation({
    mutationFn: async (d: EventDoc) =>
      await api.createEvent({ name: d.name, doc: JSON.stringify(d) }),
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
      setSelectedId(r.id);
    },
  });

  const duplicate = useMutation({
    mutationFn: async (id: number) => {
      const src = await api.getEvent({ id });
      const d = parseDoc(src.doc);
      d.name = d.name.trim() ? `${d.name}（コピー）` : "（無題のコピー）";
      d.blocks = d.blocks.map((b) => ({ ...b, done: false }));
      return await api.createEvent({ name: d.name, doc: JSON.stringify(d) });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["events"] }),
  });

  const remove = useMutation({
    mutationFn: async (id: number) => await api.deleteEvent({ id }),
    onSuccess: () => {
      setConfirmDeleteId(null);
      queryClient.invalidateQueries({ queryKey: ["events"] });
    },
  });

  if (selectedId !== null) {
    return (
      <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
        <EventEditor
          key={selectedId}
          eventId={selectedId}
          onBack={() => setSelectedId(null)}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-[860px] px-4 pb-10 pt-4">
        <p className="text-xs font-black tracking-[0.3em] text-[var(--accent)]">
          DANCE BATTLE EVENT
        </p>
        <h1 className="mt-1 text-3xl font-black leading-tight">
          イベント
          <br />
          タイムスケジュール作成
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
          予選サークルの人数を入れるだけで所要時間を自動計算。開始時刻・累計・終了予定まで並んだ進行表ができあがります。
        </p>
        <button
          type="button"
          className="mt-4 w-full rounded-[var(--radius)] bg-[var(--accent)] py-3.5 text-lg font-black text-[var(--accent-ink)] disabled:opacity-50"
          disabled={create.isPending}
          onClick={() => create.mutate()}
        >
          {create.isPending ? "作成中…" : "＋ 新しいイベントを作る"}
        </button>
        <PosterImportPanel
          onCreate={(d) => createFromDoc.mutate(d)}
          creating={createFromDoc.isPending}
        />

        <h2 className="mb-2 mt-8 text-lg font-black">保存したイベント</h2>
        {list.isPending ? (
          <p className="text-[var(--dim)]">読み込み中…</p>
        ) : list.error ? (
          <p className="text-[var(--accent)]">読み込めませんでした。</p>
        ) : list.data && list.data.events.length === 0 ? (
          <p className="rounded-[var(--radius)] border border-dashed border-[var(--border)] p-4 text-center text-sm text-[var(--dim)]">
            まだイベントがありません。上のボタンから最初のイベントを作ってください。
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {list.data?.events.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center gap-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3"
              >
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  aria-label={`イベント「${ev.name || "無題"}」を開く`}
                  onClick={() => setSelectedId(ev.id)}
                >
                  <span className="block truncate text-lg font-black">
                    {ev.name.trim() || "（無題のイベント）"}
                  </span>
                  <span className="block text-xs text-[var(--dim)]">
                    最終更新{" "}
                    {new Date(ev.updated_at).toLocaleString("ja-JP", {
                      year: "numeric",
                      month: "numeric",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`イベント「${ev.name || "無題"}」を複製`}
                  className="shrink-0 rounded-md border border-[var(--border)] px-2.5 py-1.5 text-sm font-bold"
                  onClick={() => duplicate.mutate(ev.id)}
                >
                  複製
                </button>
                {confirmDeleteId === ev.id ? (
                  <button
                    type="button"
                    aria-label={`イベント「${ev.name || "無題"}」の削除を確定`}
                    className="shrink-0 rounded-md bg-[var(--accent)] px-2.5 py-1.5 text-sm font-bold text-[var(--accent-ink)]"
                    onClick={() => remove.mutate(ev.id)}
                  >
                    本当に削除
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label={`イベント「${ev.name || "無題"}」を削除`}
                    className="shrink-0 rounded-md border border-[var(--border)] px-2.5 py-1.5 text-sm font-bold text-[var(--accent)]"
                    onClick={() => setConfirmDeleteId(ev.id)}
                  >
                    削除
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
