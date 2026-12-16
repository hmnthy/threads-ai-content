"use client";

import { createContext, Fragment, useContext, useState, type ReactNode } from "react";
import { CaretDown } from "@phosphor-icons/react";
import { partOfWhole } from "@/lib/landing";
import { DEFINITION_TONE, TYPE } from "@/lib/typeScale";

export { DEFINITION_TONE, TYPE };

// Biến thể khối theo tầng (design-system §3b X1/X3/X5, ADR-0032): app là mặc định. Landing dùng LẠI chính các khối
// của trang app (C2 — một vai, một component; Thy 2026-11-01: panel Proof của landing = panel của /topics) qua
// `LandingBlocks`: tiêu đề lùi 1 cấp (landing có thêm tầng section display-2), card bo 20px, "Method and limits" thu
// gọn sẵn, link thuật ngữ trỏ sang bảng thuật ngữ của /topics (landing không có bảng riêng), bản gọn (`compact`,
// ADR-0043 / X9: không hộp Key numbers, chỉ các gạch "What to know" khối chọn giữ). `labels` = số + tên ngắn của
// khối theo id, thay nhãn của trang app (VD khối "engagement" là 03 trên /topics, 02 trong Proof của landing)
interface BlockVariant {
  shift: 0 | 1;
  card: "app" | "landing";
  methodOpen: boolean;
  compact: boolean;
  termBase: string;
  labels: Readonly<Record<string, readonly [n: string, short: string]>>;
}
const APP_BLOCKS: BlockVariant = { shift: 0, card: "app", methodOpen: true, compact: false, termBase: "", labels: {} };
const BlockContext = createContext<BlockVariant>(APP_BLOCKS);

export function LandingBlocks({
  labels = {},
  children,
}: {
  labels?: Readonly<Record<string, readonly [n: string, short: string]>>;
  children: ReactNode;
}) {
  return (
    <BlockContext.Provider value={{ shift: 1, card: "landing", methodOpen: false, compact: true, termBase: "/topics", labels }}>
      {children}
    </BlockContext.Provider>
  );
}

// Trang app có "Method and limits" thu gọn sẵn (ADR-0043 quyết định 1, Thy 2026-12-15: chỉ /rag-pipeline — đo lớp mặc định
// 2026-12-15: 12 400 từ khi mở → 6 426 khi đóng; các trang app khác chỉ thêm ~600–1 350 nên giữ mở). Mọi thứ khác như trang app
export function MethodClosed({ children }: { children: ReactNode }) {
  const variant = useContext(BlockContext);
  return <BlockContext.Provider value={{ ...variant, methodOpen: false }}>{children}</BlockContext.Provider>;
}

// Tiêu đề theo cấp của trang app (2 = khối, 3 = mục, 4 = hộp con); trong `LandingBlocks` tag tự lùi 1 cấp nên vai
// giữ nguyên (T3/T5 đọc vai mặc định theo tag của từng tầng). `role` khi tag lệch vai mặc định (VD hộp con ngay dưới
// tiêu đề khối: cấp 3, vai box-title)
type Role = "block-title" | "section" | "box-title";
export function H({
  level,
  role,
  id,
  className = "",
  children,
}: {
  level: 2 | 3 | 4;
  role?: Role;
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  const { shift } = useContext(BlockContext);
  const Tag = `h${level + shift}` as "h2" | "h3" | "h4" | "h5";
  return (
    <Tag id={id} data-ux-role={role} className={`m-0 ${className}`}>
      {children}
    </Tag>
  );
}

// Đầu trang app, dùng chung cho mọi trang (Thy 2026-10-31: Overview + Analytics căn giữa như Topics, ADR-0029 C2):
// eyebrow trang (label 12px amber) → h1 40px → câu hỏi của trang 18px → chip mốc dữ liệu → (tuỳ chọn) mục lục khối.
// Nội dung nằm trong cùng khung 1280px với Nav và <main> — thiếu khung thì trên màn hình rộng tiêu đề dạt mép trái
// `sections` = dải mục lục khối (số + tên ngắn, cùng chữ với nhãn trên tiêu đề mỗi khối) — thấy cả trang trong 1
// dòng, nhảy thẳng tới khối (Thy 2026-10-29: đọc nhanh không sót khối)
export type PageSection = readonly [id: string, n: string, label: string];

export function PageHeader({
  eyebrow,
  title,
  question,
  chips,
  sections,
  definition,
}: {
  eyebrow: string;
  title: string;
  question: ReactNode;
  chips?: ReactNode[];
  sections?: readonly PageSection[];
  definition?: ReactNode; // định nghĩa đơn vị đếm của trang, ngay dưới câu hỏi (B3: thuật ngữ định nghĩa trước khi dùng)
}) {
  const shown = (chips ?? []).filter((chip) => chip !== null && chip !== false && chip !== "");
  return (
    <header className="border-b border-border-hairline bg-bg-card">
      <div className="mx-auto flex w-full max-w-[1280px] flex-col items-center gap-4 px-6 pb-10 pt-12 text-center">
        <span className="text-[12px] font-semibold tracking-[0.14em] text-amber-700">{eyebrow.toUpperCase()}</span>
        <h1 className="m-0 text-[40px] font-bold leading-[1.1] tracking-[-0.025em] text-text-primary">{title}</h1>
        {/* Câu hỏi + định nghĩa: CÙNG khung 720px, `pretty` (Thy chọn 2026-11-20). `balance` co từng đoạn một kiểu nên
            hai lề lệch nhau (đo 1440px: /topics câu hỏi 469px, định nghĩa 522px) — L5, cùng lỗi hero 2026-11-19 */}
        <p className="m-0 max-w-[720px] text-[18px] leading-[1.55] text-text-secondary [text-wrap:pretty]">{question}</p>
        {definition ? (
          <p className={`m-0 max-w-[720px] ${TYPE.body} ${DEFINITION_TONE} [text-wrap:pretty]`}>{rich(definition)}</p>
        ) : null}
        {shown.length > 0 ? (
          <p className="m-0 flex flex-wrap justify-center gap-2 font-mono text-[12.5px] text-text-secondary">
            {shown.map((chip, i) => (
              <span key={i} className="rounded-full border border-border-hairline bg-bg-sunken px-3 py-1">
                {chip}
              </span>
            ))}
          </p>
        ) : null}
        {sections && sections.length > 0 ? (
          <SectionIndex sections={sections} label="Sections of this page" className="mt-4 w-full border-t border-border-hairline pt-6" align="center" />
        ) : null}
      </div>
    </header>
  );
}

// Dải mục lục khối (số + tên ngắn, nhảy thẳng tới khối) — một kiểu cho đầu trang app và đầu section Proof của landing
// (Thy 2026-11-01, ADR-0032: Proof dài ~4,5 màn hình, mục lục để quét không cắt nội dung)
export function SectionIndex({
  sections,
  label,
  className = "",
  align = "start",
}: {
  sections: readonly PageSection[];
  label: string;
  className?: string;
  align?: "start" | "center";
}) {
  return (
    <nav aria-label={label} className={className}>
      <ol className={`m-0 flex list-none flex-wrap gap-2 p-0 ${align === "center" ? "justify-center" : ""}`}>
        {sections.map(([id, n, short]) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border-hairline bg-bg-card px-4 text-[15px] font-medium text-text-primary transition-colors hover:border-amber-600 hover:text-amber-700"
            >
              <span className="font-mono text-[12.5px] font-semibold text-amber-600">{n}</span>
              {short}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

// Nhãn hiện của một nhóm nút (ToggleGroup) — một kiểu chữ cho mọi trang (label 12px, §3 vai "label · th"; reviewer
// 2026-11-12: /rag-pipeline dùng TYPE.th, /analytics dùng TYPE.label). Bố cục (cạnh hay trên nhóm nút) do trang chọn.
// Trang gọi: /analytics (`AnalyticsBreakdown`), /rag-pipeline (`RagPipelineView`).
export function ControlLabel({ children }: { children: ReactNode }) {
  return <span className={TYPE.label}>{children}</span>;
}

// Nhóm nút bật/tắt — MỘT kiểu cho mọi trang (ux-reviewer 2026-10-31: 3 kiểu toggle trên 3 trang, C2/C3): chọn = viền +
// nền amber nhạt, chưa chọn = viền mảnh + nền trắng (vẫn trông bấm được), 13px w600, vùng chạm 44px, `aria-pressed`.
// `disabled` (RAG PR 3b, hợp đồng UI-0037-free-query-bm25-only: lựa chọn không chạy được VẪN HIỆN, kèm một câu vì sao —
// câu do trang đặt ngay dưới nhóm): viền đứt đậm + nền xám + chữ nhạt, không hover, `disabled` gốc của nút (bỏ khỏi thứ tự
// Tab, trình đọc màn hình báo "dimmed / unavailable"). Trang không truyền `disabled` → không đổi gì.
export function ToggleGroup<K extends string>({
  label,
  options,
  value,
  onChange,
  mono = false,
}: {
  label: string; // tên nhóm cho trình đọc màn hình
  options: readonly { key: K; label: string; disabled?: boolean }[];
  value: K | null;
  onChange: (key: K) => void;
  mono?: boolean; // nhãn là số/mã (VD "30d") → mono 12.5px
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const on = option.key === value;
        const off = option.disabled === true;
        return (
          <button
            key={option.key}
            type="button"
            aria-pressed={on}
            disabled={off}
            onClick={() => onChange(option.key)}
            className={toggleClass(on, off, mono)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

// Kiểu nút chung của `ToggleGroup` và `MultiToggleGroup` — một nguồn, để 2 nhóm nút không lệch nhau (C2)
function toggleClass(on: boolean, off: boolean, mono: boolean): string {
  return `inline-flex min-h-[44px] items-center rounded-full border px-4 font-semibold transition-colors ${
    mono ? "font-mono text-[12.5px]" : "text-[13px]"
  } ${
    // ux-reviewer vòng 1 (C3): nền sunken #fafafb gần như trắng, viền hairline chỉ đổi sang đứt → khó phân biệt
    // với nút bấm được; nay nền surface #f1f3f6 + viền đứt màu chữ muted 40 %
    off
      ? "cursor-not-allowed border-dashed border-text-muted/40 bg-bg-surface text-text-muted"
      : on
        ? "cursor-pointer border-amber-600 bg-amber-soft text-amber-700"
        : "cursor-pointer border-border-hairline bg-bg-card text-text-secondary hover:bg-bg-surface hover:text-text-primary"
  }`;
}

// Nhóm nút chọn NHIỀU — cùng kiểu nút với `ToggleGroup` (design-system §6; RAG PR 4a: lọc metadata, ADR-0041 — mỗi
// trường chọn nhiều giá trị, không chọn gì = không lọc). Mỗi nút bật / tắt riêng (`aria-pressed`); bấm nút đang bật thì
// tắt nó. Trang gọi: /rag-pipeline (`RagPipelineView`).
export function MultiToggleGroup<K extends string>({
  label,
  options,
  value,
  onChange,
  mono = false,
}: {
  label: string; // tên nhóm cho trình đọc màn hình
  options: readonly { key: K; label: string }[];
  value: readonly K[];
  onChange: (value: K[]) => void; // giữ thứ tự của `options`
  mono?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const on = value.includes(option.key);
        return (
          <button
            key={option.key}
            type="button"
            aria-pressed={on}
            onClick={() =>
              onChange(
                options
                  .map((o) => o.key)
                  .filter((key) => (key === option.key ? !on : value.includes(key))),
              )
            }
            className={toggleClass(on, false, mono)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

// Thanh kéo một giá trị — MỘT kiểu cho mọi trang (design-system §6; RAG PR 3b: k1 / b của BM25). `<input type="range">`
// gốc của trình duyệt: bàn phím (mũi tên, Home / End), trình đọc màn hình và cảm ứng có sẵn, không tự viết như tay cầm
// 2 đầu của `TimelineBrush`. Vùng chạm là khung của chính input (C4: cao 44px). Giá trị nguyên (VD phần trăm của
// ADR-0041 Luật chung 5); trang tự đổi sang số hiện qua `valueText` (chữ mono cạnh nhãn + `aria-valuetext`).
// Trang gọi: /rag-pipeline (`RagPipelineView`).
export function RangeSlider({
  label,
  value,
  min,
  max,
  step,
  valueText,
  onChange,
  disabled = false,
}: {
  label: string; // nhãn hiện, cũng là tên cho trình đọc màn hình
  value: number;
  min: number;
  max: number;
  step: number;
  valueText: string;
  onChange: (value: number) => void;
  // RAG PR 4a commit 3 (Thy chọn 2026-12-10): thanh kéo của bước chưa bật VẪN HIỆN nhưng tắt, câu vì sao do trang đặt
  // ngay dưới — cùng mẫu `ToggleGroup` `disabled`. `disabled` gốc của input: bỏ khỏi thứ tự Tab, trình đọc màn hình báo
  disabled?: boolean;
}) {
  return (
    <label className={`flex min-w-0 flex-col gap-1 ${disabled ? "opacity-60" : ""}`}>
      <span className="flex items-baseline justify-between gap-3">
        <span className={TYPE.note}>{label}</span>
        {/* giá trị nằm trong <label> → không ẩn thì thành một phần tên, trình đọc màn hình đọc 2 lần (aria-valuetext) */}
        <span aria-hidden="true" className={`${TYPE.mono} shrink-0 whitespace-nowrap font-semibold text-text-primary`}>
          {valueText}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={valueText}
        onChange={(event) => onChange(Number(event.target.value))}
        disabled={disabled}
        className={`h-11 w-full accent-amber-600 ${disabled ? "cursor-not-allowed grayscale" : "cursor-pointer"}`}
      />
    </label>
  );
}

// Ô nhập một dòng chữ — MỘT kiểu cho mọi trang (design-system §6; RAG PR 3b: câu hỏi tự gõ). Nhãn hiện ở trên (vai
// label như `ControlLabel`), ô cao 44px (C4), chữ body 15px, viền mảnh, focus viền amber. `maxLength` = giới hạn do trang
// chọn (ghi nhãn "design choice" ở chữ của trang). Trang gọi: /rag-pipeline (`RagPipelineView`).
export function TextField({
  label,
  value,
  onChange,
  placeholder,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-2">
      <span className={TYPE.label}>{label}</span>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
        className={`min-h-[44px] w-full rounded-xl border border-border-hairline bg-bg-card px-4 ${TYPE.body} text-text-primary placeholder:text-text-muted focus:border-amber-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600/30`}
      />
    </label>
  );
}

// Chữ gốc của 1 content unit (tiếng Việt / Pháp) không bao giờ đứng một mình (B2): dòng ngữ cảnh tiếng Anh nằm TRÊN
// chữ gốc, tiếng Anh đứng trước trong dòng, rồi "original language" (Thy 2026-11-01: người đọc tiếng Anh gặp ngữ cảnh
// trước, không phải đọc qua 5–9 dòng tiếng Việt). `topic`: tên topic; null = không thuộc topic nào trong lần gom cụm mới
// nhất (cùng tên "Unclustered" với trang Topics); undefined = chưa qua lần gom cụm nào. `topicCount` = số topic của lần
// gom cụm mới nhất. `size`: "body" 15px cho danh sách, "cell" 13px trong bảng (một cỡ cho mọi bảng).
// TOPIC_UNKNOWN = không đọc được thông tin topic lúc này: nhãn trung tính, không khẳng định gì (code-reviewer: "không
// biết" ≠ "rỗng"); `topicCount` null + chưa có khoá = kênh chưa gom cụm lần nào
export const TOPIC_UNKNOWN = Object.freeze({ topic: "unknown" } as const);
export type UnitTopic = string | null | undefined | typeof TOPIC_UNKNOWN;

// Tra topic của 1 content unit từ map phía server (`loadAppContext`) — một cách đọc cho mọi trang
export function topicOfUnit(topicOf: Record<string, string | null> | null, id: string): UnitTopic {
  if (topicOf === null) return TOPIC_UNKNOWN;
  return id in topicOf ? topicOf[id] : undefined;
}

// Chữ có từ được tô — MỘT kiểu cho mọi trang (design-system §6; RAG PR 3b: từ BM25 khớp trong đoạn nguồn, ADR-0037 D4).
// Thẻ `<mark>` thật (trình đọc màn hình biết đây là chỗ đánh dấu); hai tín hiệu cùng lúc — nền amber nhạt + chữ đậm —
// để màu không là tín hiệu duy nhất (A2); chữ giữ màu text-primary (không tô màu chữ để nhấn, T7). Trang tự cắt chữ
// thành mảnh (`parts`); component không tìm từ. Trang gọi: /rag-pipeline (`RagPipelineView`).
export function MatchText({ parts }: { parts: readonly { text: string; match: boolean }[] }) {
  return (
    <>
      {parts.map((part, i) =>
        part.match ? (
          <mark key={i} className="rounded-[3px] bg-amber-soft px-0.5 font-semibold text-text-primary">
            {part.text}
          </mark>
        ) : (
          <Fragment key={i}>{part.text}</Fragment>
        ),
      )}
    </>
  );
}

// `parts` (tuỳ chọn): cùng chữ với `text` nhưng đã cắt mảnh có từ được tô (`MatchText`); không truyền → chữ thường.
export function UnitText({
  text,
  topic,
  topicCount = null,
  size = "body",
  parts,
}: {
  text: string | null;
  topic: UnitTopic;
  topicCount?: number | null;
  size?: "body" | "cell";
  parts?: readonly { text: string; match: boolean }[];
}) {
  const hasText = text !== null && text.trim() !== "";
  const context = !hasText
    ? "No text, so no topic"
    : topic === TOPIC_UNKNOWN
      ? "Topic not available right now · original language"
    : topic === undefined
      ? topicCount === null
        ? "Not grouped into topics yet · original language"
        : "Published after the latest topic run · original language"
      : topic === null
        ? `Unclustered: fits none of the ${topicCount ? `${topicCount} ` : ""}topics · original language`
        : `Topic: ${topic} · original language`;
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className={TYPE.label}>{context}</span>
      <span className={size === "body" ? `${TYPE.body} text-text-primary` : `${TYPE.cell} text-text-primary`}>
        {hasText ? parts ? <MatchText parts={parts} /> : text : "(no text)"}
      </span>
    </span>
  );
}

// Nút hành động — MỘT kiểu cho mọi nút không phải toggle (C2/C3, ux-reviewer 2026-11-02: kiểu nút từng được viết lại
// ở 3 chỗ): viền mảnh + nền xám nhạt, chữ control 13px w600, vùng chạm 44px (C4), hover amber
export function ActionButton({
  onClick,
  children,
  className = "",
  ...aria
}: {
  onClick: () => void;
  children: ReactNode;
  className?: string;
  "aria-label"?: string;
  "aria-expanded"?: boolean;
  "aria-controls"?: string; // nút mở / thu một vùng có id (Lượt 2: "Show full translation" của /rag-pipeline)
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      {...aria}
      className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border border-border-hairline bg-bg-surface px-4 ${TYPE.control} text-text-primary hover:border-amber-600 hover:text-amber-700 ${className}`}
    >
      {children}
    </button>
  );
}

// Lỗi tải dữ liệu — câu cho người xem + nút thử lại (§9: error = message + retry; ux-reviewer N9). Chi tiết ở console
export function LoadError({ onRetry, what = "The data service is not reachable right now." }: { onRetry: () => void; what?: string }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border-hairline bg-bg-card p-6">
      <p className={`m-0 ${TYPE.body}`}>{what}</p>
      <ActionButton onClick={onRetry}>Try again</ActionButton>
    </div>
  );
}

// Khối nội dung của trang: card riêng, đầu khối = số thứ tự + tiêu đề h2 + 1 câu mục đích, kẻ đậm ngăn
// đầu khối với thân. Mỗi khối một mục đích, thấy được khi lướt (Thy 2026-10-29)
export function Section({
  id,
  n,
  short,
  title,
  purpose,
  aside,
  ux,
  children,
}: {
  id: string;
  n: string;
  short: string; // tên ngắn của khối — cùng chữ với dải mục lục đầu trang
  title: string;
  purpose: ReactNode;
  aside?: ReactNode;
  ux?: string; // data-ux cho máy đo (VD "hero-panel": ngoại lệ T5 của panel hero landing — ADR-0032)
  children: ReactNode;
}) {
  const { card, labels } = useContext(BlockContext);
  const [shownN, shownShort] = labels[id] ?? [n, short];
  return (
    <section
      id={id}
      data-ux={ux}
      aria-labelledby={`${id}-title`}
      // landing: panel bo 20px (X3) và cuộn tới dưới LandingNav dính (72px); app: card 12px
      className={`flex flex-col gap-8 border border-border-hairline bg-bg-card px-5 sm:px-8 ${
        card === "landing" ? "scroll-mt-[88px] rounded-[20px] py-7 sm:py-9" : "scroll-mt-6 rounded-xl py-7 sm:py-8"
      }`}
    >
      <header className="flex flex-col gap-2.5 border-b-2 border-text-primary pb-5">
        <span className="flex items-baseline gap-2">
          <span className={`${TYPE.eyebrowNum} text-amber-600`}>{shownN}</span>
          <span className={TYPE.eyebrow}>{shownShort.toUpperCase()}</span>
        </span>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-2">
          <H level={2} id={`${id}-title`} className={`${TYPE.h2} [text-wrap:balance]`}>
            {title}
          </H>
          {aside ? <span className="ml-auto">{aside}</span> : null}
        </div>
        <p className={`m-0 ${TYPE.body}`}>{purpose}</p>
      </header>
      {children}
    </section>
  );
}

// Mục trong khối: kẻ mảnh phía trên, tiêu đề h3 (+ 1 dòng ghi chú), rồi nội dung
export function SubSection({
  title,
  note,
  action,
  children,
}: {
  title: ReactNode;
  note?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 border-t border-border-hairline pt-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <H level={3} className={TYPE.h3}>
            {title}
          </H>
          {note ? <p className={`m-0 ${TYPE.note}`}>{note}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

// In đậm cụm then chốt trong chuỗi bằng `**…**` (Thy 2026-10-29: trang nhiều chữ cần điểm nhấn để đọc
// nhanh — dùng vừa đủ, 1 cụm mỗi ý là nhiều nhất)
export function rich(node: ReactNode): ReactNode {
  if (typeof node !== "string" || !node.includes("**")) return node;
  return node.split(/\*\*(.+?)\*\*/g).map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold text-text-primary">
        {part}
      </strong>
    ) : (
      part
    ),
  );
}

// Gạch đầu dòng dọc, một ý một dòng; `tone="muted"` cho lớp chi tiết dưới ý chính
export function Bullets({ items, tone = "body" }: { items: ReactNode[]; tone?: "body" | "muted" }) {
  const shown = items.filter((item) => item !== null && item !== false && item !== "");
  if (shown.length === 0) return null;
  return (
    <ul
      className={`m-0 flex ${TYPE.measure} list-disc flex-col gap-1.5 pl-5 marker:text-text-muted ${
        tone === "body" ? TYPE.body : TYPE.note
      }`}
    >
      {shown.map((item, i) => (
        <li key={i}>{rich(item)}</li>
      ))}
    </ul>
  );
}

// Số chính của một khối (ADR-0030, design-system §3b K): mỗi số có nhãn, 1 dòng nghĩa và link tới định nghĩa —
// không số trần. `share` = số này là một phần của số đứng trước (K4: thanh tỉ lệ + "N% of …")
export interface KeyNumber {
  value: string;
  label: string;
  note?: ReactNode;
  term?: string; // id mục trong "How every number on this page is computed" (anchor `term-<id>`)
  share?: { part: number; whole: number; of: string };
}

const LINK =
  "underline decoration-text-muted decoration-dotted decoration-1 underline-offset-[3px] hover:text-amber-700 hover:decoration-amber-600 hover:decoration-solid";

// Hộp Key numbers — component DUY NHẤT cho vai hộp số (K1). Số 28px căn trái trên dòng riêng → nhãn 15px w600 →
// ghi chú 13px (K2, tối đa 4 số); cao theo nội dung, dính khi ở cột phụ: `self-start` + `lg:sticky lg:top-6` (K3).
// `scope` = phạm vi hẹp hơn khối chứa (VD topic đang chọn), ghi ở dòng nhãn trên tiêu đề. `level`: 3 khi hộp nằm
// thẳng dưới tiêu đề khối h2 (tag h3, vai box-title), 4 khi nằm trong mục h3
export function KeyNumbers({ items, scope, level = 3 }: { items: KeyNumber[]; scope?: string; level?: 3 | 4 }) {
  // Link nhãn tới định nghĩa: trên landing trỏ sang bảng thuật ngữ của /topics (copy-reviewer: 9 link chết)
  const { termBase } = useContext(BlockContext);
  return (
    <div
      data-ux="key-numbers"
      className="flex flex-col gap-4 self-start rounded-xl border border-warm-border bg-warm-surface px-5 py-5 lg:sticky lg:top-6"
    >
      <div className="flex flex-col gap-1">
        {scope ? <span className={TYPE.eyebrow}>{scope.toUpperCase()}</span> : null}
        <H level={level} role={level === 3 ? "box-title" : undefined} className={TYPE.h4}>
          Key numbers
        </H>
      </div>
      <dl className="m-0 flex flex-col gap-4">
        {items.map((item) => {
          // Chữ "N% of" qua luật làm tròn chung partOfWhole (K4: xuống, "<1%"); `percent` chỉ để vẽ độ dài thanh
          const percent = item.share && item.share.whole > 0 ? (item.share.part * 100) / item.share.whole : null;
          return (
            <div key={item.label} className="flex flex-col gap-1.5 border-t border-warm-border pt-4 first:border-t-0 first:pt-0">
              <dt className="flex flex-col gap-0.5">
                <span data-ux="kn-value" className={TYPE.metric}>
                  {item.value}
                </span>
                {item.term ? (
                  <a data-ux="kn-label" href={`${termBase}#term-${item.term}`} className={`${TYPE.bodyStrong} ${LINK}`}>
                    {item.label}
                  </a>
                ) : (
                  <span data-ux="kn-label" className={TYPE.bodyStrong}>
                    {item.label}
                  </span>
                )}
              </dt>
              {percent !== null && item.share ? (
                <dd className="m-0 flex items-center gap-2.5">
                  <span aria-hidden="true" className="h-1 w-full max-w-[160px] overflow-hidden rounded-full bg-warm-border">
                    <span className="block h-full rounded-full bg-amber-600" style={{ width: `${percent}%` }} />
                  </span>
                  <span className={`${TYPE.note} whitespace-nowrap tabular-nums`}>
                    {partOfWhole(item.share.part, item.share.whole)} of {item.share.of}
                  </span>
                </dd>
              ) : null}
              {item.note ? <dd className={`m-0 ${TYPE.note}`}>{rich(item.note)}</dd> : null}
            </div>
          );
        })}
      </dl>
    </div>
  );
}

// Câu trả lời của khối: khung nhấn viền trái amber + nhãn "Answer" — tách khỏi tiêu đề và thân bài
export function Answer({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 rounded-r-xl border border-l-4 border-warm-border border-l-amber-600 bg-warm-surface px-5 py-4">
      <span className="text-[12px] font-semibold tracking-[0.06em] text-amber-700">ANSWER</span>
      <p className={`m-0 ${TYPE.answer} [text-wrap:pretty]`}>{children}</p>
    </div>
  );
}

// Câu trả lời + ý chính bên trái, hộp Key numbers bên phải (dính khi cuộn). `below` (khối trải hết bề rộng) nằm
// NGOÀI lưới 2 cột: ô dính trượt trong cả lưới, nên khối nằm chung lưới sẽ bị hộp trượt đè lên (ADR-0030 K3)
export function AnswerRow({
  answer,
  pointsTitle = "What to know",
  points: allPoints,
  landingKeep,
  landingNumbers = false,
  extra,
  keyNumbers: allNumbers,
  below,
}: {
  answer: ReactNode;
  pointsTitle?: string;
  points?: ReactNode[];
  // Bản gọn của landing (X9, ADR-0043): chỉ số các gạch giữ lại — câu giới hạn bắt buộc ở lớp chính; thiếu = giữ hết
  landingKeep?: readonly number[];
  // Bản gọn vẫn giữ hộp Key numbers khi ghi chú của hộp mang câu bắt buộc ở lớp chính (VD cảnh báo seed + n của 2 ARI,
  // UI-0035-ari-n — code-reviewer 2026-12-15)
  landingNumbers?: boolean;
  extra?: ReactNode;
  keyNumbers?: KeyNumber[];
  below?: ReactNode; // khối dài trải hết bề rộng dưới 2 cột — không kéo cột trái dài hơn hộp số
}) {
  // Bản gọn: không hộp Key numbers (số chính đã ở câu trả lời; đủ bộ ở trang app qua đường dẫn của khối)
  const { compact } = useContext(BlockContext);
  const points = compact && landingKeep && allPoints ? allPoints.filter((_, i) => landingKeep.includes(i)) : allPoints;
  const keyNumbers = compact && !landingNumbers ? undefined : allNumbers;
  const hasPoints = points !== undefined && points.some((p) => p !== null && p !== false && p !== "");
  const hasNumbers = keyNumbers !== undefined && keyNumbers.length > 0;
  return (
    <div className="flex flex-col gap-6">
      {/* Không có Key numbers → câu trả lời trải hết bề rộng (L5: không chừa nửa phải trống) */}
      <div className={hasNumbers ? "grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]" : "flex flex-col"}>
        <div className="flex flex-col gap-5">
          <Answer>{answer}</Answer>
          {hasPoints ? (
            <div className="flex flex-col gap-2">
              {/* Hộp con nằm thẳng dưới tiêu đề khối h2: tag h3, vai box-title (T5 — không nhảy h2 → h4) */}
              <H level={3} role="box-title" className={TYPE.h4}>
                {pointsTitle}
              </H>
              <Bullets items={points} />
            </div>
          ) : null}
          {extra}
        </div>
        {keyNumbers && keyNumbers.length > 0 ? <KeyNumbers items={keyNumbers} /> : null}
      </div>
      {below}
    </div>
  );
}

// Link tới định nghĩa trong bảng thuật ngữ của trang ("How every number on this page is computed")
// `tall`: vùng chạm cao 24px khi link đứng sát link khác (VD 2 link xếp chồng trong header bảng — WCAG 2.5.8)
export function TermLink({ term, children, tall = false }: { term: string; children: ReactNode; tall?: boolean }) {
  const { termBase } = useContext(BlockContext);
  return (
    <a href={`${termBase}#term-${term}`} className={`text-inherit ${LINK} ${tall ? "inline-flex min-h-[24px] items-center" : ""}`}>
      {children}
    </a>
  );
}

// Link "đọc đủ ký hiệu" ở cuối Method (chữ amber gạch chân) — cùng đích với TermLink, nên trên landing cũng trỏ sang
// bảng thuật ngữ của /topics
export function TermMore({ term, children }: { term: string; children: ReactNode }) {
  const { termBase } = useContext(BlockContext);
  return (
    <a href={`${termBase}#term-${term}`} className="font-medium text-amber-700 underline underline-offset-4">
      {children}
      {/* Ngoài /topics: nói rõ đích là trang khác (copy-reviewer S8) */}
      {termBase ? " (Topics page)" : null}
    </a>
  );
}

// Công thức 1 dòng: viết chỉ số kiểu LaTeX nhẹ — `x_i`, `x_(i)`, `x_{0.025}`, `R^d` — và component
// vẽ thành <sub>/<sup> thật. Không dùng ký tự chỉ số Unicode (ₙ, ᵢ…): IBM Plex Mono không có glyph,
// trình duyệt rơi về font khác, khó đọc ở 12.5px. Chỉ số không phải chữ/số (+, −) viết trong {}.
// `\_` / `\^` = ký tự thật, không phải chỉ số (VD tên múi giờ `America/Los\_Angeles`).
const SCRIPT = /(?<!\\)([_^])(\{([^}]*)\}|\(([^)]*)\)|([\p{L}\p{N}]+))/gu;
const literal = (text: string) => text.replace(/\\([_^])/g, "$1");

export function Formula({ children }: { children: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of children.matchAll(SCRIPT)) {
    const at = match.index ?? 0;
    if (at > last) parts.push(literal(children.slice(last, at)));
    const body = match[3] ?? (match[4] !== undefined ? `(${match[4]})` : match[5]);
    parts.push(
      match[1] === "_" ? (
        <sub key={at} className="text-[0.8em]">
          {body}
        </sub>
      ) : (
        <sup key={at} className="text-[0.8em]">
          {body}
        </sup>
      ),
    );
    last = at + match[0].length;
  }
  if (last < children.length) parts.push(literal(children.slice(last)));
  return <code className={`${TYPE.mono} whitespace-pre-wrap text-text-primary`}>{parts}</code>;
}

// Một bước phương pháp: tên + câu chữ thường, rồi công thức mono ngay dưới (lớp phụ, không đứng một mình)
export interface MethodStep {
  title: string;
  plain: ReactNode;
  formula?: string | string[]; // mảng = mỗi phương trình 1 dòng
}

// "Method and limits" — một mục h3 của khối, mở sẵn trên trang app (trừ `MethodClosed`); nút thu gọn trông rõ là nút (viền + nền +
// chevron, 44px). Cách tính (từng bước, có công thức) rồi giới hạn, xếp dọc.
export function MethodSection({
  steps,
  limits,
  more,
}: {
  steps: MethodStep[];
  limits: ReactNode[];
  more?: ReactNode; // link tới phần công thức đầy đủ của trang
}) {
  // App: mở sẵn; landing (X5) + `MethodClosed`: thu gọn sẵn — nút và nội dung giữ nguyên (C3, N1–N2). Câu ghi chú
  // chung cũ lặp 24 lần trên 5 trang (312 từ) đã bỏ (ADR-0043): tiêu đề đã nói đúng ý đó. Khi đóng, dòng ghi chú là
  // tên các mục ("Covers:", không "Steps:" — vài hộp liệt kê luật / phương án, không phải bước nối tiếp): người đọc
  // biết trong hộp có gì trước khi bấm, không thêm câu mới phải viết
  const { methodOpen } = useContext(BlockContext);
  const [open, setOpen] = useState(methodOpen);
  return (
    <SubSection
      title="Method and limits"
      note={open ? undefined : `Covers: ${steps.map((step) => step.title).join(" · ")}`}
      action={
        <ActionButton onClick={() => setOpen((value) => !value)} aria-expanded={open}>
          <CaretDown
            size={16}
            aria-hidden="true"
            className={`transition-transform duration-150 ${open ? "rotate-180" : ""}`}
          />
          {open ? "Hide method and limits" : "Show method and limits"}
        </ActionButton>
      }
    >
      {open ? (
        // Xếp dọc: cách tính rồi giới hạn (Thy 2026-10-29: 2 cột song song khó đọc); nền xám nhạt = lớp kỹ
        // thuật, tách khỏi lớp kết quả (nền ấm) và lớp bằng chứng (nền trắng)
        <div className="flex flex-col gap-7 rounded-xl border border-border-hairline bg-bg-sunken px-3.5 py-5 sm:px-7 sm:py-6">
          <div className="flex flex-col gap-3">
            <H level={4} className={TYPE.h4}>
              How it is computed
            </H>
            <ol className="m-0 flex list-decimal flex-col gap-3 pl-4 marker:text-[15px] marker:font-semibold marker:text-text-muted sm:pl-5">
              {steps.map((step) => (
                <li key={step.title} className="sm:pl-1">
                  <div className="flex flex-col gap-1.5">
                    <span className={`${TYPE.measure} ${TYPE.body}`}>
                      <span className="font-semibold text-text-primary">{step.title}.</span> {step.plain}
                    </span>
                    {step.formula ? (
                      <span className="flex w-full flex-col rounded-md border border-border-hairline bg-bg-card px-3 py-1.5">
                        {(Array.isArray(step.formula) ? step.formula : [step.formula]).map((line) => (
                          <Formula key={line}>{line}</Formula>
                        ))}
                      </span>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div className="flex flex-col gap-2">
            <H level={4} className={TYPE.h4}>
              Limits
            </H>
            <Bullets items={limits} />
          </div>
          {more ? <span className={TYPE.note}>{more}</span> : null}
        </div>
      ) : null}
    </SubSection>
  );
}

// Chú giải cho nhãn kết quả: ký hiệu + tên + vì sao một dòng mang nhãn này
export function Legend({ items }: { items: { mark: ReactNode; name: string; rule: ReactNode }[] }) {
  return (
    <dl className="m-0 flex flex-col gap-2 rounded-xl border border-border-hairline bg-bg-sunken px-5 py-4">
      {items.map((item) => (
        <div key={item.name} className="grid grid-cols-[20px_minmax(0,1fr)] items-baseline gap-2">
          <dt className="flex justify-center">
            {item.mark}
            <span className="sr-only">{item.name}</span>
          </dt>
          <dd className={`m-0 ${TYPE.measure} ${TYPE.body}`}>
            <span className="font-semibold text-text-primary">{item.name}</span> — {item.rule}
          </dd>
        </div>
      ))}
    </dl>
  );
}
