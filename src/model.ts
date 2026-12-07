// Event schedule document model + duration calculations.
//
// The whole schedule is one document: event meta, circle/staff
// assignments, and an ordered list of program blocks. Every block knows
// how to compute its own duration in seconds; the run sheet then walks
// the blocks in order, accumulating elapsed time from the event start.

export type BlockKind =
  | "qualifier"
  | "tournament"
  | "showcase"
  | "break"
  | "result"
  | "simple";

export interface CircleStaff {
  // ジャッジは1サークルに複数名（2〜3名が普通）。judgeMax まで選べる。
  judges: string[];
}

/** DJ assignment mode: one DJ for the whole venue, or one per genre. */
export type DjMode = "venue" | "genre";

export interface GenreDj {
  id: string;
  genre: string;
  dj: string;
}

interface BlockBase {
  id: string;
  done: boolean;
  // セットID：一次予選→二次予選→1on1…の流れをひとまとめの「セット」
  // として扱うための印。同じ setId のブロック同士で PICK UP 連動が
  // 完結し、セットごと複製もできる。"" = セットに属さない。
  setId: string;
  // タイムキーパーはサークル固定ではなくブロック（時間帯）ごとに変わる。1〜2名。
  timekeepers: string[];
  // 転換時間（分）：このブロックの後、次のブロックが始まるまでの間。
  // ショーケース内の入れ替え時間とは別で、時系列・累計にも含める。
  gapAfterMin: number;
  // 当日の実際の開始時刻（"HH:MM"）。"" = 未入力（予想のまま）。
  // 入力したブロックはその実績時刻に固定され、以降のブロックの
  // 予想時刻はそこから再計算される（buildSheet が唯一の判定）。
  actualStart: string;
  mcScript: string; // MC台本：このブロックで言うこと／アナウンス内容
  mcNotes: string; // MC台本：このブロック固有の注意事項
}

export interface QualifierBlock extends BlockBase {
  kind: "qualifier";
  round: string; // 一次予選 / 二次予選 / custom
  genre: string; // ジャンル（HOUSE / HIPHOP など）
  division: string; // 部門（キッズ / 一般 など）
  entries: number; // エントリー総人数
  // ジャッジはサークル固定ではなく、このブロックでその都度決める（複数名）。
  // 候補はジャッジ名簿だけ。旧docでは会場サークルのジャッジを引き継ぐ。
  judges: string[];
  pickupPerCircle: number; // PICK UP：1サークルあたり何人上げるか（0=未設定）。合計（×総サークル数）が次の予選の entries になる
  // 部門ごとの使用サークル数。キーは部門セクションのキー
  // （`${ジャンル}\n${部門}`、circleSectionsForQualifier と同じ）。
  // 例：FREESTYLE予選で リトルキッズ=1・キッズ=2・一般=1。
  // 未設定の部門は従来どおり（名簿の実際のサークル分けから計算）。
  divisionCircles: Record<string, number>;
  totalCircles: number; // 総サークル数（1サークルの人数は entries ÷ totalCircles で自動算出）
  moveSec: number; // 1ムーブの秒数
  simultaneous: number; // 同時に回すサークル数
  overrideSec: number | null; // 手動で所要を上書きした場合
}

export type RoundKey = "BEST16" | "BEST8" | "BEST4" | "FINAL";

export interface TournamentBlock extends BlockBase {
  kind: "tournament";
  genre: string; // ジャンル（HOUSE / HIPHOP など）
  division: string; // 部門（キッズ / 一般 など）
  fromRound: RoundKey;
  // 1サークル（全ジャッジ注目）でやる開始ラウンド。これより前のラウンドは
  // circlesUsed サークル同時進行。"NONE" = 最後まで同時進行。
  singleFromRound: RoundKey | "NONE";
  circlesUsed: number; // 同時進行で回すサークル数
  // 同時進行ラウンド用の A〜D サークル別ジャッジ（singleFromRound を
  // fromRound より後ろに選んだときだけ使う）。常に長さ4で、各サークルに
  // 複数名（judgeMax まで）入る。
  earlyCircleJudges: string[][];
  // 1サークル（全ジャッジ注目）ラウンドのジャッジ（複数名）。
  singleJudges: string[];
  // トーナメント表の記入内容。キー: `${round}:${matchIndex}:a|b|w`
  // (a/b = 対戦カードの名前、w = 勝者)。
  bracket: Record<string, string>;
  moves: number; // 1人あたりのムーブ数
  moveSec: number; // 1ムーブの秒数
  overrideSec: number | null;
}

export interface ShowcaseAct {
  id: string;
  name: string; // 演目名（番号は表示時に自動で振る）
}

export interface ShowcasePart {
  id: string;
  title: string; // 部の名前（例：1部／4部：チームショーケース）
  acts: ShowcaseAct[];
}

export interface ShowcaseBlock extends BlockBase {
  kind: "showcase";
  title: string;
  genre: string; // ジャンル（任意）
  division: string; // 部門（任意）
  teams: number;
  teamMin: number;
  teamSec: number;
  changeoverMin: number; // チーム間の入れ替え時間（分）
  // 部（1部・2部…）ごとの演目リスト。演目が入っている場合は
  // チーム数の代わりに演目の合計で時間を計算する。
  parts: ShowcasePart[];
  overrideSec: number | null; // 手動で所要を上書きした場合（ポスター取り込み等）
}

export interface BreakBlock extends BlockBase {
  kind: "break";
  title: string; // 休憩 / DJタイム / custom
  minutes: number;
  seconds: number;
}

export interface ResultBlock extends BlockBase {
  kind: "result";
  title: string; // 結果発表 / 結果発表・表彰 など
  minutes: number;
  seconds: number;
}

export interface SimpleBlock extends BlockBase {
  kind: "simple";
  title: string;
  minutes: number;
  seconds: number;
}

export type Block =
  | QualifierBlock
  | TournamentBlock
  | ShowcaseBlock
  | BreakBlock
  | ResultBlock
  | SimpleBlock;

/** One imported entry-list person. */
export interface EntryPerson {
  id: string;
  name: string;
  genre: string;
  division: string;
  // 割り当て済みサークル（"A"〜"D"）。エントリー表にサークル分けが
  // 書かれていた場合はその文字が入り、部門グループ内ではこの割当が
  // 自動割り振りより優先される。"" = 未割り当て（自動で割り振る）。
  circle: string;
  // チームエントリーのメンバー表記（CREW等）。あればそのまま保持する。
  members?: string;
}

export interface EventDoc {
  name: string;
  date: string;
  venue: string;
  startTime: string; // "13:00"
  // 当日の実際の開始時刻（"HH:MM"）。"" = 予定どおり。
  // 入れると全体の予想時刻がその分だけずれて再計算される。
  actualStartTime: string;
  mc: string;
  mcNotes: string; // MC台本：イベント全体の注意事項
  staffRoster: string[]; // スタッフ名簿：MC・タイムキーパー欄の候補はここだけ
  judgeRoster: string[]; // ジャッジ名簿：スタッフとは別登録。ジャッジ欄の候補はここだけ
  judgeMax: number; // 1つのジャッジ欄で選べる人数の上限（既定4、設定で増減可）
  genreMaster: string[]; // このイベントで使うジャンルのマスター
  divisionMaster: string[]; // 共通の部門マスター（ジャンル別部門がないジャンル用）
  // ジャンル別の部門リスト。部門はジャンルによって違う（例：HOUSEは
  // OPENのみ、FREESTYLEはリトルキッズ・小学生・OPEN）。キーがある
  // ジャンルはそのリストだけが出て、ないジャンルは共通リストを使う。
  genreDivisions: Record<string, string[]>;
  djMode: DjMode; // DJはサークルでは変わらない：会場で1人 or ジャンルごと
  venueDj: string; // djMode === "venue" のときの会場全体のDJ
  genreDjs: GenreDj[]; // djMode === "genre" のときのジャンル別DJ
  entriesList: EntryPerson[]; // 読み込んだエントリーリスト
  circleCount: number; // 1..4
  circles: CircleStaff[]; // always length 4, first circleCount are used
  blocks: Block[];
}

let uidCounter = 0;
export function uid(): string {
  uidCounter += 1;
  return `b${Date.now().toString(36)}-${uidCounter}`;
}

const emptyStaff = (): CircleStaff => ({ judges: [] });

export function defaultDoc(): EventDoc {
  // 標準の流れ（一次予選→二次予選→ショーケース→1on1）は最初から
  // ブロック単位で組まれていて、ひとつの「セット」として扱える。
  // ユーザーは中身を埋める・並び替える・複製するだけ。
  const flowSetId = uid();
  return {
    name: "",
    date: "",
    venue: "",
    startTime: "13:00",
    actualStartTime: "",
    mc: "",
    mcNotes: "",
    staffRoster: [],
    judgeRoster: [],
    judgeMax: 4,
    genreMaster: [...GENRE_PRESETS],
    divisionMaster: [...DIVISION_PRESETS],
    genreDivisions: Object.fromEntries(
      Object.entries(GENRE_DIVISION_PRESETS).map(([g, ds]) => [g, [...ds]]),
    ),
    djMode: "venue",
    venueDj: "",
    genreDjs: [],
    entriesList: [],
    circleCount: 4,
    circles: [emptyStaff(), emptyStaff(), emptyStaff(), emptyStaff()],
    blocks: [
      {
        id: uid(),
        kind: "qualifier",
        done: false,
        setId: flowSetId,
        timekeepers: [""],
        gapAfterMin: 3,
        actualStart: "",
        mcScript: "",
        mcNotes: "",
        round: "一次予選",
        genre: "",
        division: "",
        entries: 0,
        judges: [],
        pickupPerCircle: 4,
        divisionCircles: {},
        totalCircles: 4,
        moveSec: 40,
        simultaneous: 4,
        overrideSec: null,
      },
      {
        id: uid(),
        kind: "qualifier",
        done: false,
        setId: flowSetId,
        timekeepers: [""],
        gapAfterMin: 3,
        actualStart: "",
        mcScript: "",
        mcNotes: "",
        round: "二次予選",
        genre: "",
        division: "",
        entries: 0,
        judges: [],
        pickupPerCircle: 4,
        divisionCircles: {},
        totalCircles: 4,
        moveSec: 40,
        simultaneous: 4,
        overrideSec: null,
      },
      {
        id: uid(),
        kind: "break",
        done: false,
        setId: "",
        timekeepers: [""],
        gapAfterMin: 0,
        actualStart: "",
        mcScript: "",
        mcNotes: "",
        title: "休憩・DJタイム",
        minutes: 10,
        seconds: 0,
      },
      {
        id: uid(),
        kind: "showcase",
        done: false,
        setId: flowSetId,
        timekeepers: [""],
        gapAfterMin: 0,
        actualStart: "",
        mcScript: "",
        mcNotes: "",
        title: "ショーケース",
        genre: "",
        division: "",
        teams: 0,
        teamMin: 4,
        teamSec: 0,
        changeoverMin: 1,
        parts: [],
        overrideSec: null,
      },
      {
        id: uid(),
        kind: "tournament",
        done: false,
        setId: flowSetId,
        timekeepers: [""],
        gapAfterMin: 0,
        actualStart: "",
        mcScript: "",
        mcNotes: "",
        genre: "",
        division: "",
        fromRound: "BEST8",
        singleFromRound: "BEST8",
        circlesUsed: 4,
        earlyCircleJudges: [[], [], [], []],
        singleJudges: [],
        bracket: {},
        moves: 1,
        moveSec: 40,
        overrideSec: null,
      },
      {
        id: uid(),
        kind: "result",
        done: false,
        setId: "",
        timekeepers: [""],
        gapAfterMin: 0,
        actualStart: "",
        mcScript: "",
        mcNotes: "",
        title: "結果発表・表彰",
        minutes: 10,
        seconds: 0,
      },
    ],
  };
}

export function newBlock(
  kind: BlockKind,
  circleCount: number,
  round = "一次予選",
): Block {
  const base = { id: uid(), done: false, setId: "", timekeepers: [""], gapAfterMin: 0, actualStart: "", mcScript: "", mcNotes: "" };
  switch (kind) {
    case "qualifier":
      return {
        ...base,
        gapAfterMin: 3,
        kind,
        round,
        genre: "",
        division: "",
        entries: 0,
        judges: [],
        pickupPerCircle: 4,
        divisionCircles: {},
        totalCircles: 4,
        moveSec: 40,
        simultaneous: Math.max(1, circleCount),
        overrideSec: null,
      };
    case "tournament":
      return {
        ...base,
        kind,
        genre: "",
        division: "",
        fromRound: "BEST8",
        singleFromRound: "BEST8",
        circlesUsed: Math.max(1, circleCount),
        earlyCircleJudges: [[], [], [], []],
        singleJudges: [],
        bracket: {},
        moves: 1,
        moveSec: 40,
        overrideSec: null,
      };
    case "showcase":
      return {
        ...base,
        kind,
        title: "ショーケース",
        genre: "",
        division: "",
        teams: 0,
        teamMin: 4,
        teamSec: 0,
        changeoverMin: 1,
        parts: [],
        overrideSec: null,
      };
    case "break":
      return { ...base, kind, title: "休憩", minutes: 10, seconds: 0 };
    case "result":
      return { ...base, kind, title: "結果発表・表彰", minutes: 10, seconds: 0 };
    case "simple":
      return { ...base, kind, title: "", minutes: 5, seconds: 0 };
  }
}

// ---------- calculations ----------

export interface QualifierCalc {
  totalCircles: number;
  perCircleMax: number; // 切り上げた最大の1サークル人数（所要計算に使う）
  perCircleMin: number; // 小さい方の1サークル人数
  bigCircles: number; // perCircleMax 人のサークル数
  smallCircles: number; // perCircleMin 人のサークル数
  waves: number;
  perCircleSec: number;
  lowSec: number;
  highSec: number;
}

export function qualifierCalc(b: QualifierBlock): QualifierCalc {
  const entries = Math.max(0, Math.floor(b.entries) || 0);
  const total = Math.max(0, Math.floor(b.totalCircles) || 0);
  const sim = Math.max(1, Math.floor(b.simultaneous) || 1);
  if (entries === 0 || total === 0) {
    return {
      totalCircles: total,
      perCircleMax: 0,
      perCircleMin: 0,
      bigCircles: 0,
      smallCircles: 0,
      waves: 0,
      perCircleSec: 0,
      lowSec: 0,
      highSec: 0,
    };
  }
  // entries ÷ totalCircles: quotient everywhere, remainder spread +1 each.
  const base = Math.floor(entries / total);
  const rem = entries - base * total;
  const perCircleMax = rem > 0 ? base + 1 : base;
  const waves = Math.ceil(total / sim);
  const perCircleSec = perCircleMax * Math.max(0, b.moveSec || 0);
  const lowSec = waves * perCircleSec;
  const highSec = Math.round(lowSec * 1.5);
  return {
    totalCircles: total,
    perCircleMax,
    perCircleMin: base,
    bigCircles: rem,
    smallCircles: total - rem,
    waves,
    perCircleSec,
    lowSec,
    highSec,
  };
}

/** 予選の部門セクションごとの所要計算。 */
export interface QualifierSectionTime {
  key: string; // `${genre}\n${division}`（divisionCircles のキー）
  label: string; // "FREESTYLE／リトルキッズ"
  genre: string;
  division: string;
  people: number; // その部門の人数（エントリーリスト実数）
  configuredCircles: number | null; // 部門別に設定されたサークル数（未設定なら null）
  circles: number; // 所要計算に使うサークル数
  perCircleMax: number; // 1サークルの最大人数
  sec: number; // その部門の所要（perCircleMax × 1ムーブ秒数）
}

/**
 * 部門ごとの所要：部門の人数 ÷ その部門のサークル数で最大人数を
 * 出し、× 1ムーブ秒数。部門別サークル数（divisionCircles）が
 * 設定されている部門はそれを使い、未設定の部門は名簿の実際の
 * サークル分け（エントリー表の割当を尊重した groups）の最大人数
 * から出す。セクションは circleSectionsForQualifier が唯一の出所。
 */
export function qualifierSectionTimes(
  doc: EventDoc,
  block: QualifierBlock,
): QualifierSectionTime[] {
  const moveSec = Math.max(0, block.moveSec || 0);
  return circleSectionsForQualifier(doc, block).map((s) => {
    const raw = block.divisionCircles?.[s.key];
    const configured =
      typeof raw === "number" && Number.isFinite(raw) && raw >= 1
        ? Math.floor(raw)
        : null;
    const people = s.people.length;
    const groupMax = s.groups.reduce(
      (a, g) => Math.max(a, g.members.length),
      0,
    );
    const circles = configured ?? Math.max(1, s.groups.length);
    const perCircleMax =
      configured !== null
        ? people === 0
          ? 0
          : Math.ceil(people / configured)
        : groupMax;
    return {
      key: s.key,
      label: s.label,
      genre: s.genre,
      division: s.division,
      people,
      configuredCircles: configured,
      circles,
      perCircleMax,
      sec: perCircleMax * moveSec,
    };
  });
}

/**
 * 予選ブロックの計算所要（秒）。エントリーリストで部門セクションが
 * ある場合は部門ごとに計算し、部門は同時進行なので一番長い部門に
 * 合わせる。セクションが無い場合は従来の全体計算（qualifierCalc）。
 */
export function qualifierCalcSec(doc: EventDoc, b: QualifierBlock): number {
  const sections = qualifierSectionTimes(doc, b);
  if (sections.length > 0) {
    return sections.reduce((a, s) => Math.max(a, s.sec), 0);
  }
  return qualifierCalc(b).lowSec;
}

/** PICK UP total for one qualifier: per-circle pickups × total circles. */
export function pickupTotal(b: QualifierBlock): number {
  return (
    Math.max(0, Math.floor(b.pickupPerCircle) || 0) *
    Math.max(0, Math.floor(b.totalCircles) || 0)
  );
}

/** ラウンドの順序（一次=0、二次=1、三次=2）。未知のラウンドは -1。 */
export function qualifierRoundRank(round: string): number {
  return ROUND_PRESETS.indexOf(round.trim() as (typeof ROUND_PRESETS)[number]);
}

function normGenre(s: string): string {
  return s.trim().toUpperCase();
}
function normDivision(s: string): string {
  return s.trim();
}

/**
 * PICK UP 連動の出所になる予選ブロック群。
 * ルール（厳密）:
 * - 対象が一次予選（rank 0）なら絶対に連動しない（一次同士は読み合わない）。
 * - 対象の直前ラウンド（二次なら一次、三次なら二次）だけが出所になる。
 * - ジャンルと部門が両方とも入力済みで、完全一致するものだけ。
 *   ジャンル違い／部門違いは連動させない。
 * - 対象より前にあるブロックだけを数える。
 */
export function pickupSourceBlocks(
  blocks: Block[],
  targetIndex: number,
): QualifierBlock[] {
  const target = blocks[targetIndex];
  if (!target || target.kind !== "qualifier") return [];
  const rank = qualifierRoundRank(target.round);
  if (rank <= 0) return [];
  const g = normGenre(target.genre);
  const d = normDivision(target.division);
  if (!g || !d) return [];
  const sources: QualifierBlock[] = [];
  for (let i = 0; i < targetIndex; i++) {
    const b = blocks[i];
    if (!b || b.kind !== "qualifier") continue;
    if (qualifierRoundRank(b.round) !== rank - 1) continue;
    if (normGenre(b.genre) !== g) continue;
    if (normDivision(b.division) !== d) continue;
    if (pickupTotal(b) <= 0) continue;
    sources.push(b);
  }
  return sources;
}

/**
 * このブロックが PICK UP 連動で受け取る人数。
 * 連動が無い場合は null（＝手入力に戻る）。
 * 同じジャンル＋部門の前ラウンドが複数あれば、その合計。
 */
export function linkedPickupEntries(
  blocks: Block[],
  targetIndex: number,
): number | null {
  const sources = pickupSourceBlocks(blocks, targetIndex);
  if (sources.length === 0) return null;
  const total = sources.reduce((a, b) => a + pickupTotal(b), 0);
  return total > 0 ? total : null;
}

/**
 * PICK UP linkage（厳密版）: 二次予選は、ジャンル＋部門が完全に
 * 一致する一次予選の PICK UP 合計だけを読み込んでエントリー人数に
 * する。三次予選は同じペアの二次予選から読む。一次予選同士は
 * 絶対に読み合わない。一致する前ラウンドが無い予選は連動せず、
 * 手入力の人数をそのまま残す。Returns the doc unchanged when
 * already in sync.
 */
export function syncPickupLinks(doc: EventDoc): EventDoc {
  let changed = false;
  const blocks = doc.blocks.map((b, i) => {
    if (b.kind !== "qualifier") return b;
    const linked = linkedPickupEntries(doc.blocks, i);
    if (linked === null) return b;
    if (b.entries !== linked) {
      changed = true;
      return { ...b, entries: linked };
    }
    return b;
  });
  return changed ? { ...doc, blocks } : doc;
}

export const ROUND_ORDER = ["BEST16", "BEST8", "BEST4", "FINAL"] as const;
export const ROUND_MATCHES: Record<string, number> = {
  BEST16: 8,
  BEST8: 4,
  BEST4: 2,
  FINAL: 1,
};
export const ROUND_LABEL: Record<string, string> = {
  BEST16: "BEST16",
  BEST8: "BEST8",
  BEST4: "準決勝",
  FINAL: "決勝",
};

export interface TournamentRoundCalc {
  round: string;
  matches: number;
  sec: number;
  parallel: boolean; // true = circles run simultaneously, false = 1サークル集中
}

/** Is this round (inside the block's range) run in parallel circles? */
export function roundIsParallel(b: TournamentBlock, round: string): boolean {
  if (b.singleFromRound === "NONE") return true;
  return (
    ROUND_ORDER.indexOf(round as RoundKey) <
    ROUND_ORDER.indexOf(b.singleFromRound)
  );
}

/**
 * True when a single-circle start round is chosen AND at least one
 * earlier round runs in parallel circles — only then do the per-circle
 * (A–D) assignment fields for the early rounds appear.
 */
export function hasEarlierParallelRounds(b: TournamentBlock): boolean {
  if (b.singleFromRound === "NONE") return false;
  return (
    ROUND_ORDER.indexOf(b.singleFromRound) >
    Math.max(0, ROUND_ORDER.indexOf(b.fromRound))
  );
}

export interface TournamentCalc {
  matchSec: number;
  rounds: TournamentRoundCalc[];
  totalSec: number;
  totalMatches: number;
}

export function tournamentCalc(b: TournamentBlock): TournamentCalc {
  const idx = Math.max(0, ROUND_ORDER.indexOf(b.fromRound));
  const matchSec = 2 * Math.max(1, b.moves || 1) * Math.max(0, b.moveSec || 0);
  const circles = Math.max(1, Math.floor(b.circlesUsed) || 1);
  let totalSec = 0;
  let totalMatches = 0;
  const rounds: TournamentRoundCalc[] = [];
  for (const round of ROUND_ORDER.slice(idx)) {
    const matches = ROUND_MATCHES[round] ?? 0;
    totalMatches += matches;
    const parallel = roundIsParallel(b, round);
    const sec = parallel
      ? Math.ceil(matches / circles) * matchSec
      : matches * matchSec;
    totalSec += sec;
    rounds.push({ round, matches, sec, parallel });
  }
  return { matchSec, rounds, totalSec, totalMatches };
}

/** 部に入っている演目の合計数（0なら従来のチーム数方式）。 */
export function showcaseActCount(b: ShowcaseBlock): number {
  return (b.parts ?? []).reduce((a, p) => a + p.acts.length, 0);
}

export function showcaseCalc(b: ShowcaseBlock): {
  perfSec: number;
  totalSec: number;
  teams: number;
} {
  const perfSec = Math.max(0, b.teamMin || 0) * 60 + Math.max(0, b.teamSec || 0);
  const actCount = showcaseActCount(b);
  const teams =
    actCount > 0 ? actCount : Math.max(0, Math.floor(b.teams) || 0);
  const change = Math.max(0, b.changeoverMin || 0) * 60;
  const totalSec = teams === 0 ? 0 : teams * perfSec + (teams - 1) * change;
  return { perfSec, totalSec, teams };
}

const CIRCLED_DIGITS = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳";

/** 1 -> ①, 2 -> ② …（20まで。超えたら (n)）。 */
export function circledNumber(n: number): string {
  return n >= 1 && n <= 20 ? (CIRCLED_DIGITS[n - 1] ?? `${n}`) : `(${n})`;
}

/**
 * 出演順リストのテキスト（【○部】見出し＋番号付き演目）を
 * 部と演目に分解する。見出しのない行だけの場合は1つの部にする。
 */
export function parseShowcaseList(
  text: string,
): { title: string; acts: string[] }[] {
  const parts: { title: string; acts: string[] }[] = [];
  let current: { title: string; acts: string[] } | null = null;
  const ensure = (): { title: string; acts: string[] } => {
    if (!current) {
      current = { title: "", acts: [] };
      parts.push(current);
    }
    return current;
  };
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const bracket = line.match(/^【(.+)】$/);
    if (bracket && (bracket[1] ?? "").includes("部")) {
      current = { title: (bracket[1] ?? "").trim(), acts: [] };
      parts.push(current);
      continue;
    }
    if (/^第\s*\d+\s*部/.test(line) && line.length <= 30) {
      current = { title: line.replace(/[:：]\s*$/, "").trim(), acts: [] };
      parts.push(current);
      continue;
    }
    const name = line
      .replace(/^[①-⑳]\s*/, "")
      .replace(/^\d{1,2}\s*[.、)）]\s*/, "")
      .trim();
    if (!name) continue;
    ensure().acts.push(name);
  }
  return parts.filter((p) => p.acts.length > 0);
}

// ---------- poster photo import ----------

/** One row of a poster's 当日のタイムスケジュール (time range + item). */
export interface PosterRow {
  start: string; // "13:30"
  end: string; // "14:00"
  title: string;
  note: string;
}

export interface PosterPart {
  title: string; // 1部 / 4部：チームショーケース
  startTime: string; // "14:05" (may be "")
  acts: string[];
}

/** Everything read from one event-day guide poster. */
export interface PosterData {
  eventName: string;
  dateText: string;
  gatherTime: string;
  startTime: string;
  endTime: string;
  rows: PosterRow[];
  showcaseParts: PosterPart[];
  notices: string[];
}

/** Block kind a poster row is imported as (user can change it). */
export type PosterKind =
  | "qualifier"
  | "tournament"
  | "showcase"
  | "break"
  | "result"
  | "simple";

/** Guess a poster row's block kind from its title. */
export function classifyPosterRow(title: string): PosterKind {
  const t = title;
  if (/ショーケース/.test(t)) return "showcase";
  if (/結果発表|表彰/.test(t)) return "result";
  // 「小休憩③・ベスト4準備」のような準備休憩は休憩として扱う。
  if (/休憩/.test(t)) return "break";
  if (/決勝|ベスト\s*4|ベスト\s*8|BEST\s*(4|8|16)|準決勝/.test(t)) {
    return "tournament";
  }
  if (/予選|バトル/.test(t)) return "qualifier";
  return "simple";
}

function posterMinutes(v: string): number | null {
  const m = v.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min)) return null;
  return h * 60 + min;
}

function posterRangeSec(row: PosterRow): number {
  const s = posterMinutes(row.start);
  const e = posterMinutes(row.end);
  if (s === null || e === null) return 0;
  const d = (e - s) * 60;
  return d > 0 ? d : 0;
}

const POSTER_GENRES = [
  "FREESTYLE",
  "BREAKIN",
  "HIPHOP",
  "HOUSE",
  "LOCK",
  "POP",
  "WAACK",
  "K-POP",
];

function posterGenre(text: string): string {
  const up = text.toUpperCase();
  return POSTER_GENRES.find((g) => up.includes(g)) ?? "";
}

const POSTER_DIVISIONS: [string, string][] = [
  ["Little Kids", "リトルキッズ"],
  ["リトルキッズ", "リトルキッズ"],
  ["Kids", "キッズ"],
  ["キッズ", "キッズ"],
  ["General", "一般"],
  ["一般", "一般"],
  ["幼児", "幼児"],
  ["中高生", "中高生"],
  ["小学生", "小学生"],
];

function posterDivisions(text: string): string {
  const found: string[] = [];
  for (const [key, label] of POSTER_DIVISIONS) {
    if (text.includes(key) && !found.includes(label)) found.push(label);
  }
  return found.join("・");
}

function posterPartNumber(title: string): number | null {
  const m = title.match(/(\d+)\s*部/);
  return m ? Number(m[1]) : null;
}

function posterFromRound(title: string): RoundKey {
  if (/決勝/.test(title) && !/ベスト|BEST|準決勝/.test(title)) return "FINAL";
  if (/ベスト\s*4|BEST\s*4|準決勝/.test(title)) return "BEST4";
  if (/ベスト\s*16|BEST\s*16/.test(title)) return "BEST16";
  return "BEST8";
}

/**
 * Build a full event document from poster data the user confirmed.
 * `kinds` is aligned with `data.rows` (the kind each row imports as).
 * Row durations come from the poster's time ranges: qualifiers and
 * tournaments keep them exactly via overrideSec, the other kinds via
 * their minutes/seconds. Gaps between a row's end and the next row's
 * start become that block's 転換時間.
 */
export function buildDocFromPoster(
  data: PosterData,
  kinds: PosterKind[],
): EventDoc {
  const doc = defaultDoc();
  doc.name = data.eventName.trim();
  doc.date = data.dateText.trim();
  const firstStart = data.rows
    .map((r) => r.start.trim())
    .find((s) => posterMinutes(s) !== null);
  doc.startTime =
    firstStart ??
    (posterMinutes(data.startTime) !== null ? data.startTime.trim() : "13:00");

  const noteLines: string[] = [];
  if (data.gatherTime.trim()) noteLines.push(`集合完了 ${data.gatherTime.trim()}`);
  if (data.startTime.trim()) noteLines.push(`開始 ${data.startTime.trim()}`);
  if (data.endTime.trim()) noteLines.push(`完全退館 ${data.endTime.trim()}`);
  for (const n of data.notices) {
    const t = n.trim();
    if (t) noteLines.push(t);
  }
  doc.mcNotes = noteLines.join("\n");

  const usedParts = new Set<number>();
  const blocks: Block[] = data.rows.map((row, i) => {
    const kind = kinds[i] ?? classifyPosterRow(row.title);
    const rangeSec = posterRangeSec(row);
    const rangeMin = Math.floor(rangeSec / 60);
    const rangeRemSec = rangeSec % 60;
    const text = `${row.title} ${row.note}`;
    const genre = posterGenre(text);
    const division = posterDivisions(text);
    const noteText = [row.title.trim(), row.note.trim()]
      .filter((s) => s)
      .join("：");
    let block: Block;
    switch (kind) {
      case "showcase": {
        const b = newBlock("showcase", doc.circleCount) as ShowcaseBlock;
        b.title = row.title.trim() || "ショーケース";
        const num = posterPartNumber(row.title);
        let partIdx = data.showcaseParts.findIndex(
          (p, pi) => !usedParts.has(pi) && posterPartNumber(p.title) === num && num !== null,
        );
        if (partIdx < 0) {
          partIdx = data.showcaseParts.findIndex((_, pi) => !usedParts.has(pi));
        }
        const part = partIdx >= 0 ? data.showcaseParts[partIdx] : undefined;
        if (part) {
          usedParts.add(partIdx);
          b.parts = [
            {
              id: uid(),
              title: part.title.trim(),
              acts: part.acts
                .map((a) => a.trim())
                .filter((a) => a)
                .map((name) => ({ id: uid(), name })),
            },
          ];
        }
        const actTotal = showcaseActCount(b);
        if (actTotal > 0 && rangeSec > 0) {
          // 1演目あたりの時間は目安として割り、合計はポスターの
          // 時間帯どおりになるよう所要を上書きで固定する。
          const perf = Math.max(30, Math.round(rangeSec / actTotal));
          b.teamMin = Math.floor(perf / 60);
          b.teamSec = perf % 60;
          b.changeoverMin = 0;
          b.overrideSec = rangeSec;
        } else if (rangeSec > 0) {
          b.teams = 1;
          b.teamMin = rangeMin;
          b.teamSec = rangeRemSec;
          b.changeoverMin = 0;
        }
        block = b;
        break;
      }
      case "tournament": {
        const b = newBlock("tournament", doc.circleCount) as TournamentBlock;
        const from = posterFromRound(row.title);
        b.fromRound = from;
        b.singleFromRound = from;
        b.genre = genre;
        b.division = division;
        if (rangeSec > 0) b.overrideSec = rangeSec;
        if (noteText) b.mcNotes = noteText;
        block = b;
        break;
      }
      case "qualifier": {
        const b = newBlock("qualifier", doc.circleCount) as QualifierBlock;
        b.round = /二次/.test(row.title)
          ? "二次予選"
          : /三次/.test(row.title)
            ? "三次予選"
            : "一次予選";
        b.genre = genre;
        b.division = division;
        if (/1人\s*30秒|1人30秒/.test(text)) b.moveSec = 30;
        if (rangeSec > 0) b.overrideSec = rangeSec;
        if (noteText) b.mcNotes = noteText;
        block = b;
        break;
      }
      case "break": {
        const b = newBlock("break", doc.circleCount) as BreakBlock;
        b.title = row.title.trim() || "休憩";
        b.minutes = rangeMin;
        b.seconds = rangeRemSec;
        block = b;
        break;
      }
      case "result": {
        const b = newBlock("result", doc.circleCount) as ResultBlock;
        b.title = row.title.trim() || "結果発表・表彰";
        b.minutes = rangeMin;
        b.seconds = rangeRemSec;
        if (row.note.trim()) b.mcNotes = row.note.trim();
        block = b;
        break;
      }
      default: {
        const b = newBlock("simple", doc.circleCount) as SimpleBlock;
        b.title = row.title.trim() || "その他";
        b.minutes = rangeMin;
        b.seconds = rangeRemSec;
        if (row.note.trim()) b.mcNotes = row.note.trim();
        block = b;
        break;
      }
    }
    // 転換時間：この行の終了と次の行の開始の差。
    const next = data.rows[i + 1];
    if (next) {
      const endM = posterMinutes(row.end);
      const nextM = posterMinutes(next.start);
      if (endM !== null && nextM !== null && nextM > endM) {
        block.gapAfterMin = nextM - endM;
      }
    }
    return block;
  });
  doc.blocks = blocks;

  // 検出したジャンル／部門がマスターに無ければ足しておく（選択肢に出るように）。
  const extraGenres = new Set<string>();
  const extraDivisions = new Set<string>();
  for (const b of blocks) {
    if (b.kind === "qualifier" || b.kind === "tournament") {
      if (b.genre && !doc.genreMaster.includes(b.genre)) {
        extraGenres.add(b.genre);
      }
      for (const d of b.division.split("・")) {
        const t = d.trim();
        if (t && !doc.divisionMaster.includes(t)) extraDivisions.add(t);
      }
    }
  }
  if (extraGenres.size > 0) doc.genreMaster = [...doc.genreMaster, ...extraGenres];
  if (extraDivisions.size > 0) {
    doc.divisionMaster = [...doc.divisionMaster, ...extraDivisions];
  }
  return syncPickupLinks(doc);
}

export function blockDurationSec(doc: EventDoc, b: Block): number {
  switch (b.kind) {
    case "qualifier":
      return b.overrideSec ?? qualifierCalcSec(doc, b);
    case "tournament":
      return b.overrideSec ?? tournamentCalc(b).totalSec;
    case "showcase":
      return b.overrideSec ?? showcaseCalc(b).totalSec;
    case "break":
    case "result":
    case "simple":
      return Math.max(0, b.minutes || 0) * 60 + Math.max(0, b.seconds || 0);
  }
}

/**
 * 所要時間の出どころ。スケジュール側で「計算」由来かどうかを
 * 見分けるための唯一の判定。
 * - "calc": 設定の自動計算（エントリー人数・サークル最大人数×
 *   1ムーブ秒数など）から出た時間。そのままスケジュールに流れる。
 * - "override": overrideSec で手動上書きされた時間（計算より優先）。
 * - "direct": 休憩・結果発表・その他（分・秒を直接入力する種別）。
 */
export type DurationOrigin = "calc" | "override" | "direct";

export function durationOrigin(b: Block): DurationOrigin {
  switch (b.kind) {
    case "qualifier":
    case "tournament":
    case "showcase":
      return b.overrideSec != null ? "override" : "calc";
    case "break":
    case "result":
    case "simple":
      return "direct";
  }
}

/** "HH:MM" -> その日の分数。読めなければ null。 */
export function minutesOfDay(t: string): number | null {
  const m = (t ?? "").trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min)) return null;
  return h * 60 + min;
}

/**
 * 予定開始時刻から見た実績時刻のずれ（秒）。実績が入っていなければ
 * null。日をまたぐイベントでも崩れないよう ±12時間の範囲で寄せる。
 */
export function actualOffsetSec(plannedStart: string, actual: string): number | null {
  const p = minutesOfDay(plannedStart);
  const a = minutesOfDay(actual);
  if (p === null || a === null) return null;
  let diffMin = a - p;
  if (diffMin < -720) diffMin += 1440;
  if (diffMin > 720) diffMin -= 1440;
  return diffMin * 60;
}

export function blockTitle(b: Block): string {
  switch (b.kind) {
    case "qualifier":
      return (
        [b.round, genreDivisionLabel(b)].filter((s) => s.trim()).join(" ") ||
        "予選"
      );
    case "tournament": {
      const from =
        b.fromRound === "FINAL" ? "決勝" : `${b.fromRound}〜決勝`;
      return [genreDivisionLabel(b), `${from} 1on1`]
        .filter((s) => s.trim())
        .join(" ");
    }
    case "showcase": {
      const base = b.title.trim() || "ショーケース";
      const label = genreDivisionLabel(b);
      return label ? `${base}（${label}）` : base;
    }
    case "break":
      return b.title.trim() || "休憩";
    case "result":
      return b.title.trim() || "結果発表";
    case "simple":
      return b.title.trim() || "その他";
  }
}

export function blockDetail(doc: EventDoc, b: Block): string {
  switch (b.kind) {
    case "qualifier": {
      const sections = qualifierSectionTimes(doc, b);
      if (sections.length > 0) {
        const parts = sections.map(
          (s) =>
            `${s.label || "部門未設定"} ${s.people}人・${s.circles}サークル（最大${s.perCircleMax}人）`,
        );
        const base = `部門ごと同時進行：${parts.join(" ／ ")}・1ムーブ${b.moveSec}秒`;
        return b.pickupPerCircle > 0
          ? `${base}・PICK UP ${b.pickupPerCircle}人×${b.totalCircles}サークル＝${pickupTotal(b)}人`
          : base;
      }
      const c = qualifierCalc(b);
      if (c.perCircleMax === 0)
        return "エントリー人数とサークル数を入力すると自動計算";
      const base = `${b.entries}人 / ${c.totalCircles}サークル（1サークル最大${c.perCircleMax}人）・${b.simultaneous}サークル同時・1ムーブ${b.moveSec}秒`;
      return b.pickupPerCircle > 0
        ? `${base}・PICK UP ${b.pickupPerCircle}人×${c.totalCircles}サークル＝${pickupTotal(b)}人`
        : base;
    }
    case "tournament": {
      const c = tournamentCalc(b);
      const parallelRounds = c.rounds.filter((r) => r.parallel);
      const singleRounds = c.rounds.filter((r) => !r.parallel);
      let fmt: string;
      if (parallelRounds.length === 0) {
        fmt = "1サークル・全ジャッジ注目";
      } else if (singleRounds.length === 0) {
        fmt = `${b.circlesUsed}サークル同時進行`;
      } else {
        fmt = `${parallelRounds.map((r) => ROUND_LABEL[r.round]).join("・")}は${b.circlesUsed}サークル同時進行／${ROUND_LABEL[singleRounds[0]?.round ?? "FINAL"]}〜決勝は1サークル`;
      }
      return `${fmt}・全${c.totalMatches}試合・1人${b.moves}ムーブ×${b.moveSec}秒`;
    }
    case "showcase": {
      const c = showcaseCalc(b);
      if (c.teams === 0) return "チーム数／演目を入力すると自動計算";
      const actCount = showcaseActCount(b);
      const label =
        actCount > 0
          ? `${b.parts.length}部・全${actCount}演目`
          : `${b.teams}チーム`;
      return `${label} × ${Math.floor(c.perfSec / 60)}分${String(c.perfSec % 60).padStart(2, "0")}秒 ＋ 入れ替え${b.changeoverMin}分`;
    }
    case "break":
      return "";
    case "result":
      return "";
    case "simple":
      return "";
  }
}

/**
 * サークル進行の表示。total サークルを simultaneous ずつ同時に回し、
 * 組が変わるときは「 → 」でつなぐ。1組だけなら「同時」、複数組なら
 * 「A・B → C・Dの順（2回転）」のように回す順番まで出す。
 */
function circleSequenceText(total: number, simultaneous: number): string {
  const n = Math.max(1, Math.floor(total) || 1);
  if (n === 1) return "Aサークルのみ";
  const sim = Math.max(1, Math.floor(simultaneous) || 1);
  const letters = Array.from({ length: n }, (_, i) => circleLabel(i));
  const groups: string[][] = [];
  for (let i = 0; i < letters.length; i += sim) {
    groups.push(letters.slice(i, i + sim));
  }
  const text = groups.map((g) => g.join("・")).join(" → ");
  return groups.length > 1
    ? `${text}の順（${groups.length}回転）`
    : `${text}同時`;
}

/**
 * 回し方：当日その場でこのブロックをどう回すかの手順文。
 * 予選・1on1だけに付く（それ以外は null）。既存の入力（ジャンル・
 * 部門・サークル数・人数・PICK UP・1ムーブ秒数・同時進行数・
 * PICK UP 連動）から組み立てるだけで、新しい入力欄は要らない。
 * 谷山CUPの反省（サークルが混ざって二次予選をまとめて回した）への
 * 対応：部門は同時進行、サークルは組ごとに順番を明示する。
 * 複数行のときは "\n" 区切り（1行目が全体の進め方、以降が部門・
 * ラウンドごとの手順）。
 */
export function blockRunMethod(doc: EventDoc, b: Block): string | null {
  if (b.kind === "qualifier") {
    const lines: string[] = [];
    const idx = doc.blocks.indexOf(b);
    const rank = qualifierRoundRank(b.round);
    const linked = idx >= 0 ? linkedPickupEntries(doc.blocks, idx) : null;
    if (linked !== null && rank > 0) {
      const prev = ROUND_PRESETS[rank - 1] ?? "";
      lines.push(`${prev}の PICK UP ${linked}人が対象`);
    }
    const move = `1ムーブ${b.moveSec}秒`;
    const pickup =
      b.pickupPerCircle > 0
        ? (circles: number) =>
            ` → 各サークル上位${b.pickupPerCircle}人 PICK UP（計${b.pickupPerCircle * circles}人）`
        : () => "";
    const sections = qualifierSectionTimes(doc, b);
    if (sections.length > 0) {
      // 部門ごと同時進行：各部門が自分のサークルで回す。
      lines.push(`部門ごと同時進行・${move}`);
      for (const s of sections) {
        lines.push(
          `${s.label || "部門未設定"}：${circleSequenceText(s.circles, b.simultaneous)}（各最大${s.perCircleMax}人）${pickup(s.circles)}`,
        );
      }
    } else {
      const c = qualifierCalc(b);
      if (c.perCircleMax === 0) {
        return lines.length > 0 ? lines.join("\n") : null;
      }
      lines.push(
        `${b.entries}人／${c.totalCircles}サークル（1サークル最大${c.perCircleMax}人）・${circleSequenceText(c.totalCircles, b.simultaneous)}・${move}${pickup(c.totalCircles)}`,
      );
    }
    return lines.join("\n");
  }
  if (b.kind === "tournament") {
    const c = tournamentCalc(b);
    const lines: string[] = [];
    // ラウンドを「回し方」の同じ組にまとめる（連続する同条件の
    // ラウンドは1行に）。同時進行ラウンドで使うサークル数は
    // 試合数まで（決勝1試合を「A〜D同時」とは書かない）。
    interface RunGroup {
      label: string;
      parallel: boolean;
      circles: number;
    }
    const groups: RunGroup[] = [];
    for (const r of c.rounds) {
      const parallel = r.parallel;
      const eff = parallel
        ? Math.min(Math.max(1, Math.floor(b.circlesUsed) || 1), r.matches)
        : 1;
      const last = groups[groups.length - 1];
      const piece = `${ROUND_LABEL[r.round]}（${r.matches}試合）`;
      if (last && last.parallel === parallel && last.circles === eff) {
        last.label += `・${piece}`;
      } else {
        groups.push({ label: piece, parallel, circles: eff });
      }
    }
    for (const g of groups) {
      if (g.parallel) {
        lines.push(
          g.circles >= 2
            ? `${g.label}：${circleSequenceText(g.circles, g.circles)}進行`
            : `${g.label}：1サークルで実施`,
        );
      } else {
        lines.push(`${g.label}：1サークル・全ジャッジ注目`);
      }
    }
    lines.push(`1人${b.moves}ムーブ×${b.moveSec}秒`);
    return lines.join("\n");
  }
  return null;
}

// ---------- formatting ----------

/** Seconds -> "12:30" or "1:05:00" */
export function fmtDur(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }
  return `${m}:${String(r).padStart(2, "0")}`;
}

/** Seconds -> Japanese rough duration "10分" / "1時間15分" / "45秒" */
export function fmtDurJa(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s === 0) return "0分";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(`${h}時間`);
  if (m > 0) parts.push(`${m}分`);
  if (r > 0 && h === 0) parts.push(`${r}秒`);
  return parts.join("");
}

/** 経過秒 -> "開始+12:30"（予定より早く始まった場合は "開始−2:00"） */
export function fmtStartPlus(sec: number): string {
  return sec >= 0 ? `開始+${fmtDur(sec)}` : `開始−${fmtDur(-sec)}`;
}

/** "13:00" + elapsed seconds -> "14:05" (wraps at 24:00) */
export function clockAt(startTime: string, elapsedSec: number): string {
  const [hh = 0, mm = 0] = startTime.split(":").map(Number);
  const base = (Number.isFinite(hh) ? hh : 0) * 3600 + (Number.isFinite(mm) ? mm : 0) * 60;
  const total = (((base + elapsedSec) % 86400) + 86400) % 86400;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export interface SheetRow {
  block: Block;
  startSec: number; // elapsed at start（予定開始からの経過、実績アンカー適用後）
  durationSec: number;
  endSec: number; // elapsed at end (cumulative)
  // この行の開始が当日の実績で固定されているか（このブロック自身の
  // 実際の開始時刻、または先頭ブロックに対するイベント全体の実績）。
  anchored: boolean;
}

/**
 * 全体のタイムスケジュールを組み立てる唯一の計算。
 * - 各ブロックの所要は blockDurationSec（手動上書きがあればそれ、
 *   無ければ設定側の自動計算）がそのまま累計・開始予想に流れる。
 *   予選の自動計算は部門ごと（部門の人数÷その部門のサークル数→
 *   最大人数×1ムーブ秒数）で、部門同時進行のため最長部門に合わせる
 *   （qualifierCalcSec が唯一の判定）。
 * - 当日の実績アンカー: ブロックに実際の開始時刻が入っていれば
 *   そのブロックの開始は実績時刻に固定され、以降はそこから
 *   再計算される。イベント全体の実際の開始時刻は先頭ブロックの
 *   アンカーとして働き、全体がその分だけずれる。
 * - totalSec はプログラム自体の長さ（所要＋間の転換の合計、
 *   実績のずれは含まない）。endSec は最終ブロックの終了経過で、
 *   終了予定時刻はこちらから出す。
 */
export function buildSheet(doc: EventDoc): {
  rows: SheetRow[];
  totalSec: number;
  endSec: number;
} {
  let acc = 0;
  let program = 0;
  const rows = doc.blocks.map((block, i) => {
    let startSec = acc;
    let anchored = false;
    const own = actualOffsetSec(doc.startTime, block.actualStart);
    if (own !== null) {
      startSec = own;
      anchored = true;
    } else if (i === 0) {
      const ev = actualOffsetSec(doc.startTime, doc.actualStartTime);
      if (ev !== null) {
        startSec = ev;
        anchored = true;
      }
    }
    const durationSec = blockDurationSec(doc, block);
    const row: SheetRow = {
      block,
      startSec,
      durationSec,
      endSec: startSec + durationSec,
      anchored,
    };
    // 転換時間はブロック「間」にだけ入れる（最後のブロックの後は数えない）。
    const gapSec =
      i < doc.blocks.length - 1
        ? Math.max(0, Math.floor(block.gapAfterMin) || 0) * 60
        : 0;
    acc = row.endSec + gapSec;
    program += durationSec + gapSec;
    return row;
  });
  const last = rows[rows.length - 1];
  return { rows, totalSec: program, endSec: last ? last.endSec : 0 };
}

export const GENRE_PRESETS = [
  "HOUSE",
  "HIPHOP",
  "LOCK",
  "POP",
  "BREAKIN",
  "FREESTYLE",
];
export const DIVISION_PRESETS = [
  "リトルキッズ",
  "小学生",
  "キッズ",
  "中高生",
  "一般",
  "U-15",
  "O-16",
  "OPEN",
];
// 部門はジャンルによって違う。よくあるジャンル別の初期値
// （HOUSEはOPENのみ、FREESTYLEはリトルキッズ・小学生・OPEN）。
// ここにないジャンルは共通の部門リスト（DIVISION_PRESETS）を使う。
export const GENRE_DIVISION_PRESETS: Record<string, string[]> = {
  HOUSE: ["OPEN"],
  FREESTYLE: ["リトルキッズ", "小学生", "OPEN"],
};

/**
 * Division choices for one genre: the genre's own list when the doc
 * registers one for it, otherwise the shared (共通) division master.
 */
export function divisionsForGenre(doc: EventDoc, genre: string): string[] {
  const clean = (list: string[]): string[] =>
    list.map((s) => s.trim()).filter((s) => s);
  const g = genre.trim();
  if (g) {
    const own = doc.genreDivisions?.[g];
    if (Array.isArray(own)) {
      const c = clean(own);
      if (c.length > 0) return c;
    }
  }
  const common = clean(doc.divisionMaster ?? []);
  return common.length > 0 ? common : [...DIVISION_PRESETS];
}
// Values that used to live in the single genre/division field and are
// really divisions; parseDoc moves them into `division` for old docs.
const LEGACY_DIVISION_VALUES = ["リトルキッズ", "キッズ", "中高生", "一般"];

/** "HOUSE／キッズ" style combined label (either side may be empty). */
export function genreDivisionLabel(b: { genre: string; division: string }): string {
  return [b.genre, b.division]
    .map((s) => s.trim())
    .filter((s) => s)
    .join("／");
}
export const ROUND_PRESETS = ["一次予選", "二次予選", "三次予選"];
export const BREAK_PRESETS = ["休憩", "休憩・DJタイム", "DJタイム", "転換・準備"];
export const SIMPLE_PRESETS = [
  "開会式・オープニング",
  "結果発表",
  "結果発表・表彰",
  "閉会式",
  "集合・説明",
];
export const RESULT_PRESETS = ["結果発表", "結果発表・表彰", "表彰式"];

// ---------- circle colours (same everywhere: editor, sheet, roster) ----------

export const CIRCLE_COLORS: { bg: string; ink: string }[] = [
  { bg: "#d63a2f", ink: "#ffffff" }, // A: red
  { bg: "#2563eb", ink: "#ffffff" }, // B: blue
  { bg: "#1e9e62", ink: "#ffffff" }, // C: green
  { bg: "#e8930c", ink: "#ffffff" }, // D: orange
];

export function circleColorAt(index: number): { bg: string; ink: string } {
  return CIRCLE_COLORS[index] ?? { bg: "#6b6257", ink: "#ffffff" };
}

export function circleLabel(index: number): string {
  return index < 26 ? String.fromCharCode(65 + index) : `${index + 1}`;
}

// ---------- entry list import & circle assignment ----------

/**
 * Parse pasted/CSV entry text. One person per line; columns may be
 * comma- or tab-separated as 名前[,ジャンル[,部門[,サークル]]]. A header
 * row （名前/氏名/ジャンル/部門/サークル/name/genre/division/circle) is
 * detected and used to map columns in any order. The サークル column is
 * optional; when present its letter is kept as the person's assigned
 * circle (respected inside their genre+division group).
 */
export function parseEntryList(
  text: string,
): { name: string; genre: string; division: string; circle: string }[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l);
  if (lines.length === 0) return [];
  const splitLine = (l: string): string[] =>
    (l.includes("\t") ? l.split("\t") : l.split(",")).map((c) => c.trim());
  const headerWords: Record<
    string,
    "name" | "genre" | "division" | "circle"
  > = {
    名前: "name",
    氏名: "name",
    名: "name",
    name: "name",
    ダンサー名: "name",
    エントリー名: "name",
    ジャンル: "genre",
    genre: "genre",
    部門: "division",
    カテゴリ: "division",
    カテゴリー: "division",
    division: "division",
    サークル: "circle",
    circle: "circle",
  };
  let nameIdx = 0;
  let genreIdx = 1;
  let divisionIdx = 2;
  let circleIdx = 3;
  let start = 0;
  const firstCells = splitLine(lines[0] ?? "");
  const mapped = firstCells.map(
    (c) => headerWords[c] ?? headerWords[c.toLowerCase()],
  );
  if (mapped.some((m) => m)) {
    nameIdx = mapped.indexOf("name");
    genreIdx = mapped.indexOf("genre");
    divisionIdx = mapped.indexOf("division");
    circleIdx = mapped.indexOf("circle");
    if (nameIdx < 0) nameIdx = 0;
    start = 1;
  }
  const out: { name: string; genre: string; division: string; circle: string }[] = [];
  for (const line of lines.slice(start)) {
    const cells = splitLine(line);
    const name = (nameIdx >= 0 ? cells[nameIdx] : cells[0]) ?? "";
    if (!name) continue;
    out.push({
      name,
      genre: genreIdx >= 0 ? (cells[genreIdx] ?? "") : "",
      division: divisionIdx >= 0 ? (cells[divisionIdx] ?? "") : "",
      circle: circleIdx >= 0 ? (cells[circleIdx] ?? "") : "",
    });
  }
  return out;
}

/** Entries from the imported list that belong to one qualifier block. */
export function entriesForQualifier(
  doc: EventDoc,
  block: QualifierBlock,
): EntryPerson[] {
  const g = block.genre.trim();
  const d = block.division.trim();
  return doc.entriesList.filter((e) => {
    if (g && e.genre.trim() && e.genre.trim() !== g) return false;
    if (d && e.division.trim() && e.division.trim() !== d) return false;
    if (g && !e.genre.trim() && d && !e.division.trim()) return false;
    return true;
  });
}

/** Entries from the imported list that belong to one tournament block. */
export function entriesForTournament(
  doc: EventDoc,
  block: TournamentBlock,
): EntryPerson[] {
  const g = block.genre.trim();
  const dv = block.division.trim();
  return doc.entriesList.filter((e) => {
    if (g && e.genre.trim() && e.genre.trim() !== g) return false;
    if (dv && e.division.trim() && e.division.trim() !== dv) return false;
    return true;
  });
}

export interface CircleGroup {
  label: string;
  members: EntryPerson[];
}

/**
 * Split people into totalCircles circles with the same distribution as
 * qualifierCalc (ceil-sized circles first), labelled A, B, C, D, …
 */
export function assignCircles(
  people: EntryPerson[],
  totalCircles: number,
): CircleGroup[] {
  const total = Math.max(1, Math.floor(totalCircles) || 1);
  const groups: CircleGroup[] = [];
  if (people.length === 0) {
    for (let i = 0; i < total; i++) {
      groups.push({ label: circleLabel(i), members: [] });
    }
    return groups;
  }
  const base = Math.floor(people.length / total);
  const rem = people.length - base * total;
  let cursor = 0;
  for (let i = 0; i < total; i++) {
    const size = i < rem ? base + 1 : base;
    groups.push({
      label: circleLabel(i),
      members: people.slice(cursor, cursor + size),
    });
    cursor += size;
  }
  return groups;
}

/** Circle index (0 = A) from a stored circle letter; -1 when unusable. */
export function circleIndexFromLetter(letter: string): number {
  const c = (letter ?? "").trim().toUpperCase();
  if (c.length === 1 && c >= "A" && c <= "Z") return c.charCodeAt(0) - 65;
  return -1;
}

/**
 * Circle groups for ONE genre+division section. People who already
 * carry a circle letter (e.g. assigned on the entry sheet) keep that
 * circle; everyone else is split automatically across the circles.
 * The circle count grows past totalCircles when a stored letter needs
 * it (a section whose sheet used A–D keeps all four circles).
 */
function assignSectionCircles(
  people: EntryPerson[],
  totalCircles: number,
): CircleGroup[] {
  const total = Math.max(1, Math.floor(totalCircles) || 1);
  const hasStored = people.some((p) => circleIndexFromLetter(p.circle) >= 0);
  if (!hasStored) return assignCircles(people, total);
  const maxIdx = Math.max(
    ...people.map((p) => circleIndexFromLetter(p.circle)),
  );
  const count = Math.max(total, maxIdx + 1);
  const groups: CircleGroup[] = [];
  for (let i = 0; i < count; i++) {
    groups.push({ label: circleLabel(i), members: [] });
  }
  for (const p of people) {
    const idx = circleIndexFromLetter(p.circle);
    if (idx >= 0) groups[idx]?.members.push(p);
  }
  const unassigned = people.filter(
    (p) => circleIndexFromLetter(p.circle) < 0,
  );
  if (unassigned.length > 0) {
    const extra = assignCircles(unassigned, count);
    extra.forEach((g, i) => {
      groups[i]?.members.push(...g.members);
    });
  }
  return groups;
}

/** One genre+division slice of a qualifier, with its own A–D circles. */
export interface CircleSection {
  key: string; // `${genre}\n${division}`（divisionCircles のキーと一致）
  genre: string;
  division: string;
  label: string; // "FREESTYLE／リトルキッズ"（片方だけのこともある）
  people: EntryPerson[];
  groups: CircleGroup[];
}

/**
 * Circle rosters for one qualifier block, split per genre+division.
 * Circles are NOT shared across divisions: FREESTYLE リトルキッズ,
 * FREESTYLE キッズ and FREESTYLE 一般 each get their own A, B, C, D
 * (letters restart at A in every section), because on the day each
 * division runs as its own set of circles. A person's own
 * genre/division decides their section; when blank, the block's
 * genre/division stands in. Sections appear in first-seen order.
 */
export function circleSectionsForQualifier(
  doc: EventDoc,
  block: QualifierBlock,
): CircleSection[] {
  const people = entriesForQualifier(doc, block);
  const order: string[] = [];
  const byKey = new Map<
    string,
    { genre: string; division: string; people: EntryPerson[] }
  >();
  for (const p of people) {
    const genre = p.genre.trim() || block.genre.trim();
    const division = p.division.trim() || block.division.trim();
    const key = `${genre}\n${division}`;
    let sec = byKey.get(key);
    if (!sec) {
      sec = { genre, division, people: [] };
      byKey.set(key, sec);
      order.push(key);
    }
    sec.people.push(p);
  }
  return order.map((key) => {
    const sec = byKey.get(key) ?? { genre: "", division: "", people: [] };
    return {
      key,
      genre: sec.genre,
      division: sec.division,
      label: [sec.genre, sec.division]
        .map((s) => s.trim())
        .filter((s) => s)
        .join("／"),
      people: sec.people,
      groups: assignSectionCircles(
        sec.people,
        Math.max(1, block.totalCircles || 1),
      ),
    };
  });
}

// ---------- tournament bracket ----------

export interface BracketRound {
  round: RoundKey;
  matches: number;
}

/** Rounds shown on the bracket, from the block's start round to the final. */
export function bracketRounds(b: TournamentBlock): BracketRound[] {
  const idx = Math.max(0, ROUND_ORDER.indexOf(b.fromRound));
  return ROUND_ORDER.slice(idx).map((round) => ({
    round,
    matches: ROUND_MATCHES[round] ?? 0,
  }));
}

export function bracketKey(round: string, match: number, part: "a" | "b" | "w"): string {
  return `${round}:${match}:${part}`;
}

/** DJ responsible for one block, resolved from the doc's DJ settings. */
export function djForBlock(doc: EventDoc, block: Block): string | null {
  if (block.kind !== "qualifier" && block.kind !== "tournament") return null;
  if (doc.djMode === "venue") {
    const dj = doc.venueDj.trim();
    return dj || null;
  }
  const genre = block.genre.trim();
  if (!genre) return null;
  const hit = doc.genreDjs.find((g) => g.genre.trim() === genre);
  const dj = hit?.dj.trim() ?? "";
  return dj || null;
}

/** Non-empty timekeeper names assigned to a block. */
export function blockTimekeepers(block: Block): string[] {
  return (block.timekeepers ?? []).map((t) => t.trim()).filter((t) => t);
}

type LegacyCircle = {
  judge?: unknown;
  judges?: unknown;
  dj?: unknown;
  timekeeper?: unknown;
};
type LegacyBlock = Block & { timekeepers?: unknown };

export function parseDoc(raw: string): EventDoc {
  const fallback = defaultDoc();
  try {
    const parsed = JSON.parse(raw) as Partial<EventDoc> & {
      circles?: LegacyCircle[];
    };
    const rawCircles: LegacyCircle[] =
      Array.isArray(parsed.circles) && parsed.circles.length === 4
        ? parsed.circles
        : [];
    const toNameList = (v: unknown): string[] =>
      Array.isArray(v)
        ? v.filter((s): s is string => typeof s === "string")
        : [];
    const circles: CircleStaff[] =
      rawCircles.length === 4
        ? rawCircles.map((c) => {
            // ジャッジは複数名になった。旧形式の単一名 `judge` は
            // 1人目のジャッジとして引き継ぐ。
            const list = toNameList(c.judges);
            if (list.length > 0) return { judges: list };
            const single = typeof c.judge === "string" ? c.judge : "";
            return { judges: single.trim() ? [single] : [] };
          })
        : fallback.circles;

    // Legacy migration: DJ used to be entered per circle. The DJ does not
    // change per circle, so carry the first entered name over as the
    // venue-wide DJ.
    let venueDj = typeof parsed.venueDj === "string" ? parsed.venueDj : "";
    if (!venueDj) {
      const first = rawCircles
        .map((c) => (typeof c.dj === "string" ? c.dj.trim() : ""))
        .find((s) => s);
      if (first) venueDj = first;
    }
    // Legacy migration: timekeepers used to be fixed per circle; they now
    // rotate per block. Seed every block that has none with the distinct
    // names that were on the circles (at most 2) so no name is lost.
    const legacyKeepers = Array.from(
      new Set(
        rawCircles
          .map((c) => (typeof c.timekeeper === "string" ? c.timekeeper.trim() : ""))
          .filter((s) => s),
      ),
    ).slice(0, 2);

    const blocks: Block[] = Array.isArray(parsed.blocks)
      ? (parsed.blocks as LegacyBlock[]).map((b) => {
          const raw = b as unknown as Record<string, unknown>;
          const tks = Array.isArray(b.timekeepers)
            ? b.timekeepers
                .filter((t): t is string => typeof t === "string")
                .slice(0, 2)
            : [];
          const out: Record<string, unknown> = {
            ...raw,
            timekeepers: tks.length > 0 ? tks : [...legacyKeepers],
          };
          out.setId = typeof raw.setId === "string" ? raw.setId : "";
          const gapRaw = raw.gapAfterMin;
          out.gapAfterMin =
            typeof gapRaw === "number" && Number.isFinite(gapRaw)
              ? Math.max(0, Math.floor(gapRaw))
              : 0;
          // 当日の実際の開始時刻（旧docには無いので空＝未入力）。
          out.actualStart =
            typeof raw.actualStart === "string" ? raw.actualStart : "";
          if (b.kind === "qualifier") {
            const pk = raw.pickupPerCircle;
            out.pickupPerCircle =
              typeof pk === "number" && Number.isFinite(pk)
                ? Math.max(0, Math.floor(pk))
                : 0;
            // 部門ごとのサークル数（旧docには無いので空＝未設定）。
            const dc = raw.divisionCircles;
            out.divisionCircles =
              dc && typeof dc === "object" && !Array.isArray(dc)
                ? Object.fromEntries(
                    Object.entries(dc as Record<string, unknown>)
                      .filter(
                        (e): e is [string, number] =>
                          typeof e[1] === "number" && Number.isFinite(e[1]),
                      )
                      .map(([k, v]) => [
                        k,
                        Math.min(100, Math.max(1, Math.floor(v))),
                      ]),
                  )
                : {};
            // ジャッジはブロックごとに決める。旧doc（欄なし）では
            // 会場サークルのジャッジ全員を初期値として引き継ぐ。
            out.judges = Array.isArray(raw.judges)
              ? toNameList(raw.judges)
              : Array.from(
                  new Set(
                    circles
                      .flatMap((c) => c.judges.map((s) => s.trim()))
                      .filter((s) => s),
                  ),
                );
          }
          out.mcScript = typeof raw.mcScript === "string" ? raw.mcScript : "";
          out.mcNotes = typeof raw.mcNotes === "string" ? raw.mcNotes : "";
          // Genre/division split: old docs kept divisions （キッズ/一般 …)
          // in the single genre field; move those into `division`.
          if (b.kind === "qualifier" || b.kind === "tournament") {
            let genre = typeof raw.genre === "string" ? raw.genre : "";
            let division =
              typeof raw.division === "string" ? raw.division : "";
            if (!division && LEGACY_DIVISION_VALUES.includes(genre.trim())) {
              division = genre;
              genre = "";
            }
            out.genre = genre;
            out.division = division;
          }
          if (b.kind === "tournament") {
            // Single-circle start round: legacy docs had one format for
            // the whole block ("parallel" = never single, "single" =
            // single from the first round).
            const sfr = raw.singleFromRound;
            if (sfr !== "NONE" && !ROUND_ORDER.includes(sfr as RoundKey)) {
              out.singleFromRound =
                raw.format === "parallel"
                  ? "NONE"
                  : typeof raw.fromRound === "string"
                    ? raw.fromRound
                    : "BEST8";
            }
            delete out.format;
            // 旧形式はサークルごとに単一名（文字列）。複数名リストへ移行する。
            const judgesRaw = raw.earlyCircleJudges;
            out.earlyCircleJudges = [0, 1, 2, 3].map((i) => {
              const cell = Array.isArray(judgesRaw) ? judgesRaw[i] : undefined;
              if (Array.isArray(cell)) return toNameList(cell);
              if (typeof cell === "string")
                return cell.trim() ? [cell] : [];
              return [...(circles[i]?.judges ?? [])];
            });
            // 1サークル集中ラウンドのジャッジ。旧docには欄がないので、
            // 会場サークルのジャッジ全員を初期値として引き継ぐ。
            out.singleJudges = Array.isArray(raw.singleJudges)
              ? toNameList(raw.singleJudges)
              : Array.from(
                  new Set(
                    circles
                      .flatMap((c) => c.judges.map((s) => s.trim()))
                      .filter((s) => s),
                  ),
                );
            const br = raw.bracket;
            out.bracket =
              br && typeof br === "object" && !Array.isArray(br)
                ? Object.fromEntries(
                    Object.entries(br as Record<string, unknown>).filter(
                      (e): e is [string, string] => typeof e[1] === "string",
                    ),
                  )
                : {};
          }
          if (b.kind === "showcase") {
            if (typeof raw.genre !== "string") out.genre = "";
            if (typeof raw.division !== "string") out.division = "";
            const ov = raw.overrideSec;
            out.overrideSec =
              typeof ov === "number" && Number.isFinite(ov) && ov >= 0
                ? Math.floor(ov)
                : null;
            // 部・演目リスト（旧docにはないので空から始める）。
            const rawParts = raw.parts;
            out.parts = Array.isArray(rawParts)
              ? rawParts.map((p) => {
                  const pp = (p ?? {}) as Record<string, unknown>;
                  const actsRaw = Array.isArray(pp.acts) ? pp.acts : [];
                  return {
                    id:
                      typeof pp.id === "string" && pp.id ? pp.id : uid(),
                    title: typeof pp.title === "string" ? pp.title : "",
                    acts: actsRaw.map((a) => {
                      const aa = (a ?? {}) as Record<string, unknown>;
                      return {
                        id:
                          typeof aa.id === "string" && aa.id
                            ? aa.id
                            : uid(),
                        name: typeof aa.name === "string" ? aa.name : "",
                      };
                    }),
                  };
                })
              : [];
          }
          // Per-circle headcount split: old docs entered people per
          // circle by hand; derive the total circle count from it.
          if (b.kind === "qualifier") {
            const tc = raw.totalCircles;
            if (typeof tc !== "number" || !Number.isFinite(tc)) {
              const entries =
                typeof raw.entries === "number" ? raw.entries : 0;
              const per = typeof raw.perCircle === "number" ? raw.perCircle : 0;
              out.totalCircles =
                entries > 0 && per > 0
                  ? Math.max(1, Math.ceil(entries / per))
                  : 4;
            }
            delete out.perCircle;
          }
          return out as unknown as Block;
        })
      : [];

    const genreDjs: GenreDj[] = Array.isArray(parsed.genreDjs)
      ? parsed.genreDjs
          .filter(
            (g): g is GenreDj =>
              !!g && typeof g === "object" && typeof g.genre === "string",
          )
          .map((g) => ({
            id: typeof g.id === "string" && g.id ? g.id : uid(),
            genre: g.genre,
            dj: typeof g.dj === "string" ? g.dj : "",
          }))
      : [];

    const staffRoster: string[] = Array.isArray(parsed.staffRoster)
      ? parsed.staffRoster.filter((s): s is string => typeof s === "string")
      : [];

    // ジャッジ名簿はスタッフ名簿とは別。旧doc（この欄がない）では、
    // すでに割り当て済みのジャッジ名を集めて初期名簿にする（名前を失わない）。
    const judgeRoster: string[] = Array.isArray(parsed.judgeRoster)
      ? parsed.judgeRoster.filter((s): s is string => typeof s === "string")
      : Array.from(
          new Set(
            [
              ...circles.flatMap((c) => c.judges),
              ...blocks.flatMap((b) =>
                b.kind === "tournament"
                  ? [...b.earlyCircleJudges.flat(), ...b.singleJudges]
                  : b.kind === "qualifier"
                    ? b.judges
                    : [],
              ),
            ]
              .map((s) => s.trim())
              .filter((s) => s),
          ),
        );
    const judgeMax =
      typeof parsed.judgeMax === "number" && Number.isFinite(parsed.judgeMax)
        ? Math.min(8, Math.max(1, Math.floor(parsed.judgeMax)))
        : 4;
    // 旧docから引き継いだジャッジが上限を超えていたら切り取る。
    for (const b of blocks) {
      if (b.kind === "tournament" && b.singleJudges.length > judgeMax) {
        b.singleJudges = b.singleJudges.slice(0, judgeMax);
      }
      if (b.kind === "qualifier" && b.judges.length > judgeMax) {
        b.judges = b.judges.slice(0, judgeMax);
      }
    }

    const stringList = (v: unknown): string[] =>
      Array.isArray(v)
        ? v.filter((s): s is string => typeof s === "string")
        : [];
    const genreMaster = Array.isArray(parsed.genreMaster)
      ? stringList(parsed.genreMaster)
      : [...GENRE_PRESETS];
    const divisionMaster = Array.isArray(parsed.divisionMaster)
      ? stringList(parsed.divisionMaster)
      : [...DIVISION_PRESETS];
    // Genre-specific division lists. Docs saved before this field
    // existed start from the built-in per-genre presets (HOUSE=OPEN,
    // FREESTYLE=リトルキッズ・小学生・OPEN); a saved map is kept as is,
    // even when empty (ジャンル別を全部やめて共通に戻した状態).
    const rawGenreDivisions: unknown = parsed.genreDivisions;
    const genreDivisions: Record<string, string[]> = {};
    if (
      rawGenreDivisions &&
      typeof rawGenreDivisions === "object" &&
      !Array.isArray(rawGenreDivisions)
    ) {
      for (const [g, v] of Object.entries(
        rawGenreDivisions as Record<string, unknown>,
      )) {
        if (g.trim()) genreDivisions[g] = stringList(v);
      }
    } else {
      for (const [g, ds] of Object.entries(GENRE_DIVISION_PRESETS)) {
        genreDivisions[g] = [...ds];
      }
    }
    const entriesList: EntryPerson[] = Array.isArray(parsed.entriesList)
      ? parsed.entriesList
          .filter(
            (e): e is EntryPerson =>
              !!e && typeof e === "object" && typeof e.name === "string",
          )
          .map((e) => ({
            id: typeof e.id === "string" && e.id ? e.id : uid(),
            name: e.name,
            genre: typeof e.genre === "string" ? e.genre : "",
            division: typeof e.division === "string" ? e.division : "",
            // エントリー表で割り当て済みのサークル文字は失わない。
            circle: typeof e.circle === "string" ? e.circle : "",
            ...(typeof e.members === "string" && e.members
              ? { members: e.members }
              : {}),
          }))
      : [];

    return syncPickupLinks({
      ...fallback,
      ...parsed,
      staffRoster,
      judgeRoster,
      judgeMax,
      genreMaster,
      divisionMaster,
      genreDivisions,
      entriesList,
      djMode: parsed.djMode === "genre" ? "genre" : "venue",
      actualStartTime:
        typeof parsed.actualStartTime === "string"
          ? parsed.actualStartTime
          : "",
      venueDj,
      genreDjs,
      circles,
      blocks,
    });
  } catch {
    return fallback;
  }
}
