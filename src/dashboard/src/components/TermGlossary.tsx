"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CaretDown } from "@phosphor-icons/react";
import { ActionButton, Formula, rich, TYPE } from "@/components/AppBlock";

// Bảng thuật ngữ của một trang app: các nhóm mục, mỗi mục có mỏ neo `term-<id>` để link `#term-<id>` (TermLink,
// TermMore, nhãn Key numbers) nhảy tới. Tách từ `TopicMethods.tsx` (PR 2a RAG, Thy chốt 2026-11-25) để /topics và
// /rag-pipeline dùng một markup — trang gọi: /topics (`TopicMethods`), /rag-pipeline (`RagPipelineView`).
// Mỗi mục: chữ thường → công thức → nghĩa từng ký hiệu → giá trị của lần chạy này.
// Thu gọn sẵn (ADR-0043 quyết định 4, Thy 2026-12-15: bảng dài ~2 000 / ~1 700 từ, người mới bấm khi cần): câu dẫn
// + nút luôn hiện; các mục vẫn ở trong DOM (`hidden`) nên mỏ neo `term-<id>` còn đó, và link `#term-<id>` — bấm trên
// trang hay đến từ trang khác (landing → /topics) — tự mở bảng rồi cuộn tới đúng mục.

export interface TermEntry {
  id: string; // anchor `term-<id>` — các khối trên trang link tới đây
  term: string;
  plain: ReactNode;
  formula?: string[];
  where?: ReactNode[];
  thisRun?: ReactNode;
}

export interface TermGroup {
  title: string;
  lead: string;
  entries: TermEntry[];
}

// `intro` tuỳ chọn (Lượt 2, 2026-12-15): /rag-pipeline bỏ câu dẫn meta; /topics vẫn truyền câu của nó
export function TermGroups({ intro, groups }: { intro?: ReactNode; groups: TermGroup[] }) {
  const [open, setOpen] = useState(false);
  // Mục cần cuộn tới sau khi bảng mở — cuộn trong effect sau khi React đã vẽ bảng (rAF có lúc chạy trước: link sâu
  // `/rag-pipeline#term-…` mở bảng mà không cuộn — ux-reviewer 2026-12-15). Ref, không state: setState trong effect
  // gây render dây chuyền (eslint react-hooks)
  const pending = useRef<string | null>(null);
  const anchors = groups.flatMap((group) => group.entries.map((entry) => `term-${entry.id}`));
  // Chuỗi, không phải mảng: `groups` dựng mới mỗi lần render — phụ thuộc mảng làm effect chạy lại mỗi lần, mở lại
  // bảng ngay sau khi người đọc bấm "Hide" (địa chỉ vẫn còn #term-…)
  const anchorKey = anchors.join(" ");
  useEffect(() => {
    // Mở khi địa chỉ trỏ tới một mục của bảng: lúc tải trang và mỗi lần bấm link thuật ngữ (hashchange)
    const ids = new Set(anchorKey.split(" "));
    function follow() {
      // So thẳng, không decodeURIComponent: id `term-…` toàn ASCII, còn hash sai mã hoá ("#%") làm decode ném lỗi
      // và sập trang (code-reviewer 2026-12-15)
      const id = window.location.hash.slice(1);
      if (!ids.has(id)) return;
      const el = document.getElementById(id);
      // bảng đang mở: mục đã thấy được → cuộn luôn (open không đổi thì effect dưới không chạy)
      if (el && el.offsetParent !== null) {
        el.scrollIntoView();
        return;
      }
      pending.current = id;
      setOpen(true);
    }
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [anchorKey]);
  useEffect(() => {
    if (!open || pending.current === null) return;
    document.getElementById(pending.current)?.scrollIntoView();
    pending.current = null;
  }, [open]);
  function toggle() {
    // Đóng thì xoá #term-… khỏi địa chỉ: còn giữ thì bấm lại đúng link đó không đổi hash → không có `hashchange`,
    // bảng không mở lại (link chết — code-reviewer + ux-reviewer 2026-12-15); tải lại trang cũng không tự mở
    if (open && window.location.hash.startsWith("#term-")) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    pending.current = null; // mở bằng nút: không cuộn tới mục của lần trước
    setOpen((value) => !value);
  }
  return (
    <>
      <div className="flex flex-col items-start gap-3">
        {intro === undefined ? null : <p className={`m-0 ${TYPE.measure} ${TYPE.body}`}>{intro}</p>}
        <ActionButton onClick={toggle} aria-expanded={open}>
          <CaretDown size={16} aria-hidden="true" className={`transition-transform duration-150 ${open ? "rotate-180" : ""}`} />
          {open ? "Hide all terms" : `Show all ${anchors.length} terms`}
        </ActionButton>
      </div>
      {/* `hidden` của Tailwind (display: none), không thuộc tính `hidden`: class `contents` sẽ đè thuộc tính đó */}
      <div className={open ? "contents" : "hidden"}>
      {groups.map((group) => (
        <div key={group.title} className="flex flex-col gap-2 border-t border-border-hairline pt-7">
          <div className="flex flex-col gap-1">
            <h3 className={`m-0 ${TYPE.h3}`}>{group.title}</h3>
            <p className={`m-0 ${TYPE.note}`}>{group.lead}</p>
          </div>
          <dl className="m-0 flex flex-col">
            {group.entries.map((entry) => (
              <div
                key={entry.id}
                id={`term-${entry.id}`}
                className="grid scroll-mt-24 grid-cols-1 gap-x-8 gap-y-2 border-b border-bg-surface py-4 last:border-b-0 md:grid-cols-[220px_minmax(0,1fr)]"
              >
                <dt className={TYPE.h4}>{entry.term}</dt>
                <dd className="m-0 flex flex-col gap-2.5">
                  <p className={`m-0 ${TYPE.measure} ${TYPE.body} [text-wrap:pretty]`}>{entry.plain}</p>
                  {entry.formula ? (
                    // xuống dòng được ở khổ hẹp — không thanh cuộn lồng (luật bố cục)
                    <div className="flex w-full flex-col gap-0.5 rounded-lg border border-border-hairline bg-bg-sunken px-3.5 py-2.5">
                      {entry.formula.map((line) => (
                        <Formula key={line}>{line}</Formula>
                      ))}
                    </div>
                  ) : null}
                  {entry.where && entry.where.length > 0 ? (
                    <ul className={`m-0 flex ${TYPE.measure} list-disc flex-col gap-1 pl-5 text-[13px] leading-[1.55] text-text-secondary marker:text-text-muted`}>
                      {entry.where.map((item, i) => (
                        <li key={i}>{rich(item)}</li>
                      ))}
                    </ul>
                  ) : null}
                  {entry.thisRun ? (
                    <p className={`m-0 ${TYPE.measure} text-[13px] leading-[1.55] text-text-secondary`}>
                      <span className="font-semibold text-text-primary">This run: </span>
                      {entry.thisRun}
                    </p>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
      </div>
    </>
  );
}
