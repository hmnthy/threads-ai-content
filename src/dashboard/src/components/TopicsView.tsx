"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowDown } from "@phosphor-icons/react";
import {
  AnswerRow,
  Bullets,
  H,
  KeyNumbers,
  MethodSection,
  Section,
  SubSection,
  TermLink,
  TermMore,
  ToggleGroup,
  TYPE,
  UnitText,
  type KeyNumber,
} from "@/components/AppBlock";
import { rateNote } from "@/components/DistributionCaption";
import { TopicEngagementPanel } from "@/components/LandingProof";
import { TopicComparisonTable } from "@/components/TopicComparisonTable";
import { TopicMap3D } from "@/components/TopicMap3D";
import { TopicMethods } from "@/components/TopicMethods";
import type { ContentUnit } from "@/lib/api";
import { count, dayMonthYear, firstLine, parisDate, partOfWhole, pct, testTimes, UNIT_NOUN, type LandingData } from "@/lib/landing";
import { topicMark } from "@/lib/topicColors";
import { sectionShort } from "@/lib/topicSections";

// Trang /topics (ADR-0023 1a): "kênh viết về gì, và có topic nào có engagement khác phần còn lại
// của kênh không?". Tầng A (card 12px viền hairline, design-system §7). Dựng lại 2026-10-29 theo
// luật "trình bày như nhà nghiên cứu NLP" (.claude/rules/dashboard.md) sau khi Thy bác bản đầu:
// mỗi khối = số + tiêu đề h2 + mục đích → câu trả lời (khung nhấn) + ý chính + số chính (cột phải) →
// các mục h3 (bằng chứng) → "Method and limits" MỞ SẴN; công thức đầy đủ ở khối cuối (`TopicMethods`).
// Lần bác thứ 2 (Thy 2026-10-29): tiêu đề phải lớn hơn nội dung và tách khối rõ để đọc nhanh không sót
// — thang chữ `TYPE` (AppBlock.tsx); bản đồ bên trái, mỗi topic 1 màu (lib/topicColors.ts).
const noun = UNIT_NOUN;
const H4 = TYPE.h4;

// Ô màu + hình của topic (chú giải cho bản đồ): tròn cho 8 topic đầu, thoi cho 9–16, vuông cho 17–24
function Swatch({ index, size = 12 }: { index: number; size?: number }) {
  const mark = topicMark(index);
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 ${
        mark.shape === "circle" ? "rounded-full" : mark.shape === "diamond" ? "rotate-45 rounded-[2px]" : "rounded-[2px]"
      }`}
      style={{ width: size * (mark.shape === "circle" ? 1 : 0.8), height: size * (mark.shape === "circle" ? 1 : 0.8), background: mark.cssVar }}
    />
  );
}

// Một luật làm tròn cho mọi "phần của tổng" (K4) — helper chung `partOfWhole` (copy-reviewer: "16 · 10%" cạnh
// "9% of 163" là một số mang 2 giá trị)
const share = partOfWhole;

export function TopicsView({ data, units }: { data: LandingData; units: ContentUnit[] }) {
  return (
    <div className="flex flex-col gap-10">
      <PageIntro data={data} units={units} />
      <TopicProfilePanel data={data} units={units} />
      <TopicEngagementPanel data={data} noun={noun} />
      <TopicComparisonTable data={data} noun={noun} />
      <StabilityPanel data={data} />
      <TopicMethods
        run={data.summary.latest_cluster_run}
        method={data.topicTests?.method ?? null}
        minPosts={data.summary.min_posts_to_compare}
      />
    </div>
  );
}

function PageIntro({ data, units }: { data: LandingData; units: ContentUnit[] }) {
  const run = data.summary.latest_cluster_run;
  const total = data.summary.content_units;
  const noText = data.summary.units_without_text;
  // Bài có chữ nhưng chưa qua lần chạy NLP (umap null) — đếm riêng, không gộp vào nhiễu
  // (UI-L20260830-precomputed, UI-L20260902-no-text-excluded)
  const waiting = units.filter((unit) => unit.umap === null && unit.full_text.trim()).length;
  const chain: KeyNumber[] = [
    {
      value: count(total),
      label: "content units",
      note: (
        <>
          Every content unit collected so far, as of the latest <TermLink term="snapshot">snapshot</TermLink>.
        </>
      ),
      term: "content-unit",
    },
  ];
  if (run) {
    chain.push(
      {
        value: count(run.n_units),
        label: "with text, in the latest clustering run",
        note:
          noText > 0
            ? // Không nhắc "cũng không có views": dòng excluded khối 03 đã nói (UI-0011-excluded, ADR-0043 W2)
              `${noText} have no text to embed (for example, a repost with no caption).`
            : "Every content unit has text.",
        term: "embedding",
        share: { part: run.n_units, whole: total, of: count(total) },
      },
      {
        value: count(run.n_units - run.n_noise),
        label: `in ${run.n_clusters} topics`,
        note: `The other ${count(run.n_noise)} fit no topic and stay unclustered.`,
        term: "hdbscan",
        share: { part: run.n_units - run.n_noise, whole: run.n_units, of: count(run.n_units) },
      },
    );
  }
  return (
    <Section
      id="intro"
      n="01"
      short={sectionShort("intro")}
      title="How to read this page"
      purpose="Defines the unit every number counts."
    >
      <AnswerRow
        answer="Every count and rate on this page is about content units: one post as published, plus the follow-up parts its author added in the same thread."
        points={[
          "**Comments are left out**, including the author's own replies to followers, so topics reflect what was published, not the conversation under it.",
          "**Rates are per 100 views of the opening post**: engagement counts likes, replies, reposts and quotes; share counts reposts and quotes; conversation counts replies.",
          <>
            Every term and formula is defined in{" "}
            <a href="#terms" className="font-medium text-amber-700 underline underline-offset-4">
              the last block
            </a>
            .
          </>,
          !data.sameExcludedPosts && data.channel.excluded > 0
            ? `${data.channel.excluded} of ${count(data.channel.total)} excluded: no views recorded. No rate includes them.`
            : null,
          waiting > 0
            ? `${waiting} ${waiting === 1 ? "content unit was" : "content units were"} published after the latest clustering run and ${waiting === 1 ? "waits" : "wait"} for the next one.`
            : null,
        ]}
        keyNumbers={chain}
      />
    </Section>
  );
}

// Dùng lại trên landing (Thy 2026-11-01, ADR-0032): `full = false` bỏ bảng mọi content unit, thay bằng 1 dòng trỏ sang /topics
export function TopicProfilePanel({ data, units, full = true }: { data: LandingData; units: ContentUnit[]; full?: boolean }) {
  const run = data.summary.latest_cluster_run;
  const [sel, setSel] = useState<string>(data.topics[0].id);
  const selected = data.topics.find((t) => t.id === sel) ?? data.topics[0];
  const embedded = useMemo(() => units.filter((unit) => unit.umap !== null), [units]);
  // Tử số và mẫu số cùng 1 nguồn: đếm trên chính các unit đã embed (không dùng post_count)
  const countOf = useMemo(() => {
    const counts = new Map<string, number>();
    for (const unit of embedded) {
      if (unit.topic) counts.set(unit.topic.topic_id, (counts.get(unit.topic.topic_id) ?? 0) + 1);
    }
    return counts;
  }, [embedded]);
  const labelOf = useMemo(() => new Map(data.topics.map((t) => [t.id, t.name])), [data.topics]);
  const maxN = Math.max(...data.topics.map((t) => countOf.get(t.id) ?? 0), 1);
  const topicIds = useMemo(() => data.topics.map((t) => t.id), [data.topics]);
  const selectedIndex = Math.max(0, topicIds.indexOf(selected.id));
  const inRun = embedded.length;
  const unclustered = embedded.filter((unit) => unit.topic === null).length;
  // Tham số thiếu trong API → câu viết bằng chữ (như TopicMethods), không hiện "?"
  const param = (key: string, fallback: string) => {
    const value = run?.params[key];
    return value === undefined || value === null ? fallback : String(value);
  };

  return (
    <Section
      id="topics"
      n="02"
      short={sectionShort("topics")}
      title="What does the channel write about?"
      purpose="Groups the content units into topics from their text alone."
    >
      <AnswerRow
        answer={
          run
            ? run.n_noise === 0
              ? `${run.n_clusters} topics cover every content unit in the latest clustering run.`
              : `${run.n_clusters} topics cover ${count(run.n_units - run.n_noise)} of the ${count(run.n_units)} content units in the latest clustering run (${share(run.n_units - run.n_noise, run.n_units)}).`
            : "No clustering run is stored yet."
        }
        points={[
          "Topics are found from the **text alone** (no predefined categories, no views or interactions), so comparing their engagement afterwards is not circular.",
        ]}
        // Bản gọn của landing (X9, ADR-0043): giữ lý do phương pháp "text alone" (nay là gạch duy nhất; giữ prop
        // tường minh để gạch thêm sau này không tự lên landing). "Unclustered" nói ở ghi chú Key numbers, cách chọn topic
        // ở chú thích bản đồ (ADR-0043 W2)
        landingKeep={[0]}
        keyNumbers={
          run
            ? [
                {
                  value: `${run.n_clusters}`,
                  label: "topics",
                  note: `Groups of similar texts found by a density-based clustering method (HDBSCAN); each needs at least ${param("hdbscan_min_cluster_size", "a minimum number of")} content units.`,
                  // Mục thuật ngữ "Topic" đã bỏ (lặp mục HDBSCAN — ADR-0043 W2) → link thẳng tới HDBSCAN
                  term: "hdbscan",
                },
                {
                  value: count(unclustered),
                  label: "unclustered",
                  // Câu thứ 2 chuyển từ hàng "Unclustered share" của bảng "Measures …" đã bỏ (ADR-0043 W2)
                  note: "No dense group around them; none is forced into a topic. A high share can mean one-off subjects or strict topic boundaries; this page does not tell the two apart.",
                  term: "hdbscan",
                  share: { part: unclustered, whole: inRun, of: `the ${count(inRun)} in the latest run` },
                },
              ]
            : undefined
        }
      />

      <SubSection
        title="Topics and their map"
        note="Each colour is one topic. Select one to highlight it and open its profile below."
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div className="flex flex-col gap-3">
            <H level={4} className={H4}>Map of the content units</H>
            <TopicMap3D units={embedded} activeId={selected.id} labelOf={labelOf} topicIds={topicIds} />
            <Bullets
              tone="muted"
              items={[
                <>
                  Each dot is one content unit, placed by the {param("umap_n_components", "few")} numbers{" "}
                  <TermLink term="umap">UMAP</TermLink> computed from its text. Drag to rotate; hover a dot to read it.
                </>,
                "**Colour and shape name the topic** (see the list); the selected topic has larger dots. Grey rings are unclustered.",
                "Nearby dots have similar meaning; the axes have no units, and far-apart topics are not necessarily more different.",
              ]}
            />
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
              <H level={4} className={H4}>Topics (select one)</H>
              <span className={TYPE.label}>content units · % of {count(inRun)}</span>
            </div>
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
              {data.topics.map((t, i) => {
                const n = countOf.get(t.id) ?? 0;
                const on = t.id === selected.id;
                return (
                  <li key={t.id}>
                    {/* < sm: tên 1 dòng đủ rộng, bar + số xuống dòng dưới */}
                    <button
                      type="button"
                      onClick={() => setSel(t.id)}
                      aria-pressed={on}
                      className={`grid min-h-[44px] w-full cursor-pointer grid-cols-[16px_minmax(0,1fr)_64px] items-center gap-x-3 gap-y-1 rounded-[10px] border px-2.5 py-1.5 text-left xl:grid-cols-[16px_minmax(0,1fr)_minmax(40px,90px)_64px] ${
                        on ? "border-text-primary bg-bg-sunken" : "border-transparent bg-transparent hover:bg-bg-surface"
                      }`}
                    >
                      <Swatch index={i} />
                      <span className={`col-span-2 xl:col-span-1 text-[15px] leading-[1.35] ${on ? "font-semibold text-text-primary" : "text-text-primary"}`}>
                        {t.name}
                      </span>
                      <span className="relative col-start-2 h-1.5 overflow-hidden rounded-full bg-bg-surface xl:col-start-auto">
                        <span
                          className="absolute inset-y-0 left-0 rounded-full"
                          style={{ width: `${(n / maxN) * 100}%`, background: topicMark(i).cssVar }}
                        />
                      </span>
                      <span className={`text-right ${TYPE.mono} text-text-secondary`}>
                        {n} · {share(n, inRun)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <span className={`grid grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-x-3 px-2.5 pt-1 text-[15px] text-text-muted`}>
              <span aria-hidden="true" className="box-border inline-block h-3 w-3 rounded-full border-[1.5px] border-chart-dot" />
              <span>Unclustered</span>
              <span className={TYPE.mono}>
                {unclustered} · {share(unclustered, inRun)}
              </span>
            </span>
          </div>
        </div>
      </SubSection>

      <TopicProfile selected={selected} index={selectedIndex} count={countOf.get(selected.id) ?? 0} inRun={inRun} />

      {full ? (
        <UnitTable embedded={embedded} data={data} selectedId={selected.id} selectedName={selected.name} labelOf={labelOf} />
      ) : (
        <p className={`m-0 ${TYPE.body}`}>
          The{" "}
          <Link href="/topics#topics" className="font-medium text-amber-700 underline underline-offset-4">
            Topics page
          </Link>{" "}
          lists every content unit in each topic, with its engagement rate and similarity to the centre.
        </p>
      )}

      <MethodSection
        steps={[
          {
            title: "Text",
            plain: "The full text of each content unit: the opening post plus the author's follow-up parts. Content units without text are left out.",
          },
          {
            title: "Embedding",
            plain: (
              <>
                {run?.model_id ?? "A multilingual model"} turns each text into a vector of {run?.embedding_dim ? count(run.embedding_dim) : "many"} numbers,
                scaled to length 1 so only its direction matters. The model places texts with similar meaning in similar
                directions.
              </>
            ),
            formula: "e = model(text),  ||e|| = 1",
          },
          {
            title: "Compression",
            plain: `UMAP compresses each vector to ${param("umap_n_components", "a few")} numbers, keeping each content unit's nearest neighbours (${param("umap_n_neighbors", "a fixed number of them")}) close. Its seed is fixed${run?.params.umap_random_state != null ? ` (${run.params.umap_random_state})` : ""}, so the same set of content units always gives the same map.`,
          },
          {
            title: "Clustering",
            plain: `HDBSCAN groups content units that sit densely together, with at least ${param("hdbscan_min_cluster_size", "a minimum number of content units")} per topic${run?.params.cluster_selection_method === "leaf" ? '; the "leaf" setting keeps the finest groups' : ""}. The rest are unclustered.`,
            formula: "d_mreach(a, b) = max( core(a), core(b), d(a, b) )",
          },
          // Chuyển từ Method khối Stability (số này chỉ hiện ở Key numbers khối này — Thy 2026-12-15, ADR-0043 W2)
          {
            title: "Unclustered share",
            plain: "Unclustered content units divided by all content units in the run.",
          },
          {
            title: "Profile",
            plain: "Each topic's centre is the average direction of its vectors; similarity to centre ranks its content units, most typical first. Keywords are words frequent in the topic but rare elsewhere.",
            formula: ["similarity(i, t) = e_i · c_t", "W(w, t) = tf(w, t) · log(1 + A ÷ f(w))"],
          },
          {
            title: "Name",
            plain: "Claude writes each name from the text of up to 15 content units nearest the centre. The name plays no part in any test.",
          },
        ]}
        limits={[
          "Names are written by Claude and **can be wrong at the edges** of a topic.",
          "Another UMAP seed can draw the topics differently. This was measured once, not on the current topics (see the stability block below).",
        ]}
        more={
          <>
            Every symbol is explained in{" "}
            <TermMore term="embedding">
              Finding topics
            </TermMore>
            .
          </>
        }
      />
    </Section>
  );
}

function TopicProfile({
  selected,
  index,
  count: n,
  inRun,
}: {
  selected: LandingData["topics"][number];
  index: number;
  count: number;
  inRun: number;
}) {
  // Hộp Key numbers chung (ADR-0030): một kết quả thống kê = một dòng (median là số, IQR + n ở ghi chú — K5)
  const facts: KeyNumber[] = [
    {
      value: count(n),
      label: "content units in this topic",
      term: "hdbscan",
      share: { part: n, whole: inRun, of: `the ${count(inRun)} in the latest run` },
    },
    selected.stats.n > 0
      ? {
          value: pct(selected.stats.median),
          label: "median engagement rate",
          term: "median",
          note: rateNote(selected.stats, 2, "No content unit in this topic has recorded views yet."),
        }
      : {
          value: "—",
          label: "median engagement rate",
          term: "recorded-views",
          note: "No content unit in this topic has recorded views, so there is no rate to show.",
        },
  ];
  // runs_keeping_label = 0 khi topic vừa được đặt/đặt lại tên ở lần chạy mới nhất
  // (src/nlp/topic_identity.py); đếm lần chạy hằng ngày, không phải "clustering" (cách chia khác nhau)
  const naming = [
    selected.labeledAt ? `Name and description written by Claude${selected.labelModel ? ` (${selected.labelModel})` : ""} on ${dayMonthYear(selected.labeledAt)}.` : "Name and description written by Claude.",
    selected.runsKeepingLabel === 0
      ? "Named in the latest clustering run."
      : // n = 1 không viết "the last 1 daily run" (copy-reviewer PR 2b)
        selected.runsKeepingLabel === 1
        ? "Name unchanged in the daily run since."
        : `Name unchanged in the ${selected.runsKeepingLabel} daily runs since.`,
  ].filter(Boolean) as string[];

  return (
    <SubSection
      title={
        <span className="inline-flex items-center gap-2.5">
          <Swatch index={index} size={14} />
          <span>Selected topic: {selected.name}</span>
        </span>
      }
      note={naming.join(" ")}
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="flex flex-col gap-2">
          <H level={4} className={H4}>What it is about</H>
          {selected.description ? (
            <p className={`m-0 ${TYPE.measure} ${TYPE.body}`}>{selected.description}</p>
          ) : (
            <p className={`m-0 ${TYPE.body}`}>No description stored for this topic.</p>
          )}
          <div className="mt-4" />
          <div className="flex flex-col gap-2">
            <H level={4} className={H4}>Keywords</H>
            <p className={`m-0 ${TYPE.note}`}>
              Chosen by <TermLink term="keywords">c-TF-IDF</TermLink>: frequent in this topic, rare in the others.
            </p>
            {selected.keywords.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {selected.keywords.map((kw) => (
                  <span key={kw} className={`rounded-md bg-bg-surface px-2 py-[3px] ${TYPE.cell} text-text-primary`}>
                    {kw}
                  </span>
                ))}
              </div>
            ) : (
              <span className={TYPE.body}>No keywords stored for this topic.</span>
            )}
            <Bullets
              tone="muted"
              items={[
                "Original language (mostly Vietnamese, some French), not translated; the English topic name says what they are about.",
              ]}
            />
          </div>
        </div>
        <KeyNumbers items={facts} scope={`Selected topic · ${selected.name}`} level={4} />
      </div>

      <div className="flex flex-col gap-2">
        <H level={4} className={H4}>Most typical content units</H>
        <span className={TYPE.label}>
          The {selected.representatives.length} nearest the topic&apos;s centre · original language ·{" "}
          <TermLink term="similarity">similarity to centre</TermLink> (cosine, at most 1)
        </span>
        {selected.representatives.length === 0 ? (
          <span className={TYPE.body}>No content units stored for this topic.</span>
        ) : (
          <ol className="m-0 flex list-none flex-col p-0">
            {selected.representatives.map((rep) => (
              <li key={rep.id} className="grid grid-cols-[minmax(0,1fr)_56px] items-baseline gap-4 border-b border-bg-surface py-2.5">
                {/* Dòng ngữ cảnh dùng chung (ADR-0031, ux-reviewer B2): tiếng Anh đứng trước "original language" */}
                <UnitText text={rep.text} topic={selected.name} />
                <span className={`text-right ${TYPE.mono} font-medium`}>{rep.similarity?.toFixed(3) ?? "—"}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </SubSection>
  );
}

const PAGE = 20; // số dòng hiện trước ở chế độ "All" — tránh bảng 1 khung cuộn lồng (ux-reviewer S2)

function UnitTable({
  embedded,
  data,
  selectedId,
  selectedName,
  labelOf,
}: {
  embedded: ContentUnit[];
  data: LandingData;
  selectedId: string;
  selectedName: string;
  labelOf: Map<string, string>;
}) {
  // Bảng content unit: 1 topic hoặc cả lần gom cụm. Mỗi dòng hiện tên topic tiếng Anh TRÊN chữ gốc, cùng ô
  // (`UnitText`, như Analytics — Thy 2026-11-01: người đọc tiếng Anh gặp ngữ cảnh trước; luồng song ngữ 2026-10-29)
  const [scope, setScope] = useState<"topic" | "all">("topic");
  const [showAll, setShowAll] = useState(false);
  const order = useMemo(() => new Map(data.topics.map((t, i) => [t.id, i])), [data.topics]);
  const bySimilarity = (a: ContentUnit, b: ContentUnit) =>
    (b.topic?.centroid_similarity ?? -2) - (a.topic?.centroid_similarity ?? -2);
  const members =
    scope === "topic"
      ? embedded.filter((unit) => unit.topic?.topic_id === selectedId).sort(bySimilarity)
      : [...embedded].sort(
          (a, b) =>
            (a.topic ? (order.get(a.topic.topic_id) ?? 998) : 999) -
              (b.topic ? (order.get(b.topic.topic_id) ?? 998) : 999) || bySimilarity(a, b),
        );
  const shown = scope === "all" && !showAll ? members.slice(0, PAGE) : members;
  const topicOf = (unit: ContentUnit) =>
    unit.topic ? (labelOf.get(unit.topic.topic_id) ?? "Unnamed topic") : null;
  const topicCount = data.summary.latest_cluster_run?.n_clusters ?? null;
  const rate = (unit: ContentUnit) => (unit.metrics ? pct(unit.metrics.engagement_rate) : "no views recorded");
  const sim = (unit: ContentUnit) => unit.topic?.centroid_similarity?.toFixed(3) ?? "—";

  return (
    <div className="flex flex-col gap-3 border-t border-border-hairline pt-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <H level={3} className={TYPE.h3}>
          {scope === "topic"
            ? `Every content unit in “${selectedName}”, most typical first`
            : `All ${count(embedded.length)} content units in the latest clustering run, by topic`}
        </H>
        {/* Một kiểu toggle cho mọi trang (AppBlock `ToggleGroup`, ux-reviewer X3) */}
        <ToggleGroup
          label="Which content units to list"
          options={[
            { key: "topic", label: "This topic" },
            { key: "all", label: "All content units" },
          ]}
          value={scope}
          onChange={(value) => {
            setScope(value);
            setShowAll(false);
          }}
        />
      </div>
      <Bullets
        tone="muted"
        items={[
          "Unclustered rows have no English topic name.",
          "Parts: how many posts make up the content unit (the opening post plus its follow-ups).",
          "Engagement rate: the opening post's rate in the latest data.",
        ]}
      />
      {members.length === 0 ? (
        <span className={TYPE.body}>No content units to list.</span>
      ) : (
        <>
          {/* ≥ md: bảng; < md: mỗi dòng 1 thẻ để các cột số không nằm ngoài màn hình (ux-reviewer B9) */}
          <table className="hidden w-full table-fixed border-collapse text-left md:table">
            <colgroup>
              <col />
              <col className="w-[104px]" />
              <col className="w-[56px]" />
              <col className="w-[96px]" />
              <col className="w-[96px]" />
            </colgroup>
            <thead>
              {/* align-bottom: tiêu đề 1 dòng và 2 dòng chung đường chân, sát hàng số liệu (ux-reviewer L3) */}
              <tr className="border-b border-rule align-bottom">
                <th scope="col" className={`px-3 py-2 ${TYPE.th}`}>Content unit: topic in English, then the first line as written</th>
                <th scope="col" className={`px-3 py-2 ${TYPE.th}`}>Published (Paris time)</th>
                <th scope="col" className={`px-3 py-2 text-right ${TYPE.th}`}>Parts</th>
                <th scope="col" className={`px-3 py-2 text-right ${TYPE.th}`}>
                  <TermLink term="rates">Engagement rate</TermLink>
                </th>
                <th scope="col" className={`px-3 py-2 text-right ${TYPE.th}`}>
                  <TermLink term="similarity">Similarity</TermLink>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((unit) => (
                <tr key={unit.id} className="border-b border-bg-surface align-baseline hover:bg-bg-sunken">
                  <td className="px-3 py-2">
                    <UnitText text={firstLine(unit.full_text)} topic={topicOf(unit)} topicCount={topicCount} size="cell" />
                  </td>
                  <td className={`whitespace-nowrap px-3 py-2 ${TYPE.mono} text-text-secondary`}>
                    {unit.timestamp ? dayMonthYear(unit.timestamp) : "—"}
                  </td>
                  <td className={`px-3 py-2 text-right ${TYPE.mono} text-text-secondary`}>{unit.continuation_count + 1}</td>
                  <td className={`px-3 py-2 text-right ${TYPE.mono} text-text-primary`}>{rate(unit)}</td>
                  <td className={`px-3 py-2 text-right ${TYPE.mono} text-text-primary`}>{sim(unit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="m-0 flex list-none flex-col p-0 md:hidden">
            {shown.map((unit) => (
              <li key={unit.id} className="flex flex-col gap-1 border-b border-bg-surface py-3">
                <UnitText text={firstLine(unit.full_text)} topic={topicOf(unit)} topicCount={topicCount} size="cell" />
                {/* cặp nhãn + giá trị không tách khi xuống dòng (ux-reviewer P2); đuôi "· Paris time" là khối nowrap
                    riêng nên màn 320px chỉ ngắt trước nó, không tràn mép thẻ (ux-reviewer 2026-11-02) */}
                <span className="flex flex-wrap gap-x-3 gap-y-0.5">
                  {[
                    ["published", unit.timestamp ? dayMonthYear(unit.timestamp) : "—", unit.timestamp ? "· Paris time" : ""],
                    ["parts", `${unit.continuation_count + 1}`, ""],
                    ["engagement rate", rate(unit), ""],
                    ["similarity", sim(unit), ""],
                  ].map(([label, value, suffix]) => (
                    <span key={label}>
                      <span className="whitespace-nowrap">
                        <span className={TYPE.label}>{label} </span>
                        <span className={`${TYPE.mono} text-text-secondary`}>{value}</span>
                      </span>
                      {/* dấu cách ở NGOÀI khối nowrap — chỗ duy nhất được ngắt dòng */}
                      {suffix ? <>{" "}<span className={`whitespace-nowrap ${TYPE.mono} text-text-secondary`}>{suffix}</span></> : null}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
          {scope === "all" && members.length > PAGE ? (
            <button
              type="button"
              onClick={() => setShowAll((value) => !value)}
              aria-expanded={showAll}
              className="inline-flex min-h-[44px] w-fit cursor-pointer items-center gap-2 rounded-full border border-border-hairline bg-bg-surface px-4 text-[13px] font-semibold text-text-primary hover:border-amber-600 hover:text-amber-700"
            >
              <ArrowDown size={16} aria-hidden="true" className={showAll ? "rotate-180" : ""} />
              {showAll ? `Show the first ${PAGE} only` : `Show all ${count(members.length)} content units`}
            </button>
          ) : null}
        </>
      )}
    </div>
  );
}

export function StabilityPanel({ data }: { data: LandingData }) {
  const run = data.summary.latest_cluster_run;
  const history = data.topicTests?.history ?? null;
  const fmt = (value: number | null | undefined) => (value === null || value === undefined ? "—" : value.toFixed(2));
  // n của từng số (landing: "Every figure says how many content units it rests on"): ARI chỉ tính trên unit có ở cả 2
  // lần chạy, nên n của nó khác n của lần chạy; null = lần chạy không lưu bảng chuyển → không ghi số
  const unitsOf = (n: number | null | undefined) => (n === null || n === undefined ? null : `${count(n)} ${n === 1 ? UNIT_NOUN.one : UNIT_NOUN.many}`);
  // Chỉ ghép n khi có ARI: lần gom cụm đầu tiên lưu bảng chuyển toàn 0 nhưng ARI null ("On the 0 …" cạnh "—" sai nghĩa)
  const nClustered = run?.ari_clustered_only == null ? null : unitsOf(run.ari_n_clustered_both);
  const nCommon = run?.ari_vs_previous == null ? null : unitsOf(run.ari_n_common);
  const nRun = unitsOf(run?.n_units);
  // Câu trả lời không tự đặt ngưỡng "ổn định" (UI-0004-ari-two-ways, ADR-0024): luật bền chốt ở ADR-0036, chưa áp
  // → mọi phép so là gợi ý. Không suy "cùng cách chia" từ ARI = 1: ARI chỉ tính trên unit có mặt ở
  // cả 2 lần (ADR-0024 bằng chứng 1, .claude/rules/pipeline-db.md).
  // Bảng "Measures of the latest clustering run" đã bỏ (ADR-0043 W2: lặp Key numbers cùng khối) → câu "Not computed"
  // khi ARI / DBCV null nay nằm ở ghi chú Key numbers (UI-0004-ari-two-ways)
  const notComputedAri = "Not computed: no previous run, or fewer than 2 content units to compare.";
  // Cảnh báo seed chỉ khi ARI làm tròn = "1.00" VÀ lần chạy không có content unit mới (ari_n_common = n_units):
  // cùng seed + cùng đầu vào thì 1.00 chỉ là lặp lại được; có bài mới mà vẫn 1.00 thì câu này sai (ml-review-nlp W1).
  // ari_n_common null (không lưu bảng chuyển) → ẩn câu
  const seedNote = (ari: number | null | undefined) =>
    run != null &&
    run.params.umap_random_state != null &&
    fmt(ari) === "1.00" &&
    run.ari_n_common != null &&
    run.ari_n_common === run.n_units
      ? " Same seed every run, so 1.00 shows reproducibility, not stability."
      : "";

  return (
    <Section
      id="stability"
      n="05"
      short={sectionShort("stability")}
      title="How stable are these topics?"
      purpose="Shows how much the topics change between runs and how well separated they are, which limits how far any result above can be trusted."
    >
      <AnswerRow
        answer="A topic that stands out on this page is at most a lead, not a finding: the current topics have not been rerun with other random seeds. The one check so far, on the topics of Nov 4, 2026, produced no finding."
        points={[
          "New content units can **re-draw the topic boundaries** every day; test results have appeared and disappeared as the boundaries moved.",
          "**Fixed in advance**: a lead must stand out again, in the same direction, in at least 75 of 100 reruns (other seeds, 3% of content units left out at random).",
          "On the topics of Nov 4, 2026, no topic stood out to begin with. Across the reruns, the most often any topic stood out the same way (same rate, same direction) was 9 of 100, far below 75.",
        ]}
        // Bản gọn của landing (X9, ADR-0043; Thy chọn (a) 2026-12-15): giữ cả 3 gạch — ranh giới vẽ lại + kết quả test
        // đã xuất hiện rồi biến mất (bằng chứng thực nghiệm của "lead" ở lớp mặc định), luật chốt trước, kết quả lần kiểm
        // Nov 4. Giữ prop tường minh để gạch thêm sau này không tự lên landing. Số clustering đã kiểm nằm ở Key numbers
        landingKeep={[0, 1, 2]}
        landingNumbers
        // Mốc giờ của lần gom cụm ngay trong khối (landing từng ghi "clustered … Paris time" ở Proof — promise-audit
        // 2026-11-02, gói 3); cùng kiểu câu với mốc kiểm định. Hiện cả /topics và landing
        extra={
          run ? (
            <p className={`m-0 ${TYPE.note}`}>
              Clustered on {testTimes(run.run_at, null)}{nRun ? `, from the ${nRun} that had text when it ran` : ""}.
            </p>
          ) : null
        }
        keyNumbers={
          run
            ? [
                // 2 cách tính ARI luôn đi cùng nhau (UI-0004-ari-two-ways) — không chọn số đẹp; 2 dòng liền kề, mỗi ô
                // một số (K2)
                {
                  value: fmt(run.ari_clustered_only),
                  label: "ARI vs the previous run, topics only",
                  // Cảnh báo seed ở lớp đầu (Thy 2026-11-01): cùng seed thì 1.00 là lặp lại được, chưa phải bền.
                  // So trên số đã làm tròn: 0.996 cũng hiện "1.00" và cũng cần câu này (code-reviewer)
                  note:
                    run.ari_clustered_only === null
                      ? notComputedAri
                      : `On ${nClustered ? `the ${nClustered}` : "content units"} with a topic in both runs. 1 = identical grouping, about 0 = chance.${seedNote(run.ari_clustered_only)}`,
                  term: "ari",
                },
                {
                  value: fmt(run.ari_vs_previous),
                  label: "ARI vs the previous run, all content units",
                  // Cùng cảnh báo seed với ô trên: số này cũng 1.00 khi dữ liệu không đổi (copy-reviewer 2026-11-02)
                  note:
                    run.ari_vs_previous === null
                      ? notComputedAri
                      : `On ${nCommon ? `the ${nCommon}` : "content units"} present in both runs. Moves into or out of unclustered count as changes.${seedNote(run.ari_vs_previous)}`,
                  term: "ari",
                },
                {
                  value: run.dbcv === null ? "—" : run.dbcv.toFixed(3),
                  label: "DBCV of this run",
                  note:
                    run.dbcv === null
                      ? "Not computed: fewer than 2 topics."
                      : `From −1 to 1, higher = better separated topics; no standard pass mark.${
                          // bài unclustered chỉ vào mẫu số của trọng số |t|/n → kéo DBCV về 0 (xuống khi dương)
                          nRun ? ` Weighted over all ${nRun}; the ${count(run.n_noise)} unclustered pull it toward 0.` : ""
                        }`,
                  term: "dbcv",
                },
                ...(history && history.clusterings_compared > 0
                  ? [
                      {
                        value: `${history.clusterings_compared}`,
                        label: "clusterings tested",
                        note: `Distinct groupings the tests have run on${history.since ? ` since ${parisDate(history.since)}` : ""}.`,
                        term: "stood-out",
                      },
                    ]
                  : []),
              ]
            : undefined
        }
      />

      <MethodSection
        steps={[
          {
            title: "Agreement with the previous run",
            plain: "Take the content units present in both runs and count the pairs both runs put together, corrected for chance (adjusted Rand index). Computed twice: on content units with a topic in both runs, and with unclustered counted as one group.",
            formula: "ARI = (Σ_ij C(n_ij, 2) − E) ÷ (1/2 [Σ_i C(a_i, 2) + Σ_j C(b_j, 2)] − E)",
          },
          {
            title: "Separation of this run",
            plain: `DBCV compares, for each topic, how loose it is inside with how far it sits from the nearest other topic, weighted by topic size (n counts every content unit in the run). Computed on the ${run?.params.umap_n_components ?? "compressed"} UMAP numbers HDBSCAN clustered.`,
            formula: "DBCV = Σ_t (|t| ÷ n) · (sep(t) − spread(t)) ÷ max(sep(t), spread(t))",
          },
        ]}
        limits={[
          // Câu "same UMAP seed … reproducibility, not stability" đã bỏ: ghi chú Key numbers mang cảnh báo này, chỉ khi
          // không có content unit mới (ml-review-nlp W1). Câu "mixes two changes" sửa theo ml-review-nlp W2: rerun tách
          // may rủi (seed) với dữ liệu (bỏ 3%), không phải "bài mới" với "vẽ lại do chúng"
          "ARI only covers content units present in both runs, so a run that adds new content units can still score 1.00 on the old ones.",
          "Day-to-day changes mix two causes: new content units, and chance (any input change re-draws UMAP's layout). Reruns separate them: other seeds (chance), or also 3% left out at random (data). These reruns ran once, not on the current topics.",
          "DBCV is computed on the compressed UMAP numbers, not on the full embeddings.",
        ]}
        more={
          <>
            Every symbol is explained in{" "}
            <TermMore term="dbcv">
              Quality and stability of the topics
            </TermMore>
            .
          </>
        }
      />
    </Section>
  );
}
