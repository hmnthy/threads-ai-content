// Bảng dùng chung của /rag-pipeline (tách khỏi `RagPipelineView.tsx` ở RAG PR 4b commit 3 để khối 09 A/B dùng lại mà
// không import vòng; nội dung giữ nguyên)
import type { ReactNode } from "react";

import { TYPE } from "@/components/AppBlock";

// Bảng của trang (bảng 7 cách chia, bảng 19 bài, bảng cặp cosine): một kiểu cho cả 3 (PR 2b commit 3, NIT review
// commit 1: header lệch cột vì `pr-2` bị `pr-4` đè, cột nhảy khi đổi dòng chọn, hàng có hover mà không bấm được, số
// màu secondary trong khi bảng khác dùng primary). `table-fixed` + `colgroup`: bề rộng cột cố định, chữ đậm ở dòng
// chọn không đẩy cột. Mọi ô cùng `px-3` → header thẳng cột với số. Cột số căn phải, tabular-nums (K6). Dòng chọn có
// chữ (cột đầu tự ghi "selected"), không chỉ màu nền. Màn hẹp: cuộn ngang trong khung riêng, chọn được bằng bàn phím
// (axe scrollable-region-focusable)
export type Column<R> = { header: string; width: string; numeric?: boolean; cell: (row: R) => ReactNode };

export function DataTable<R>({
  label,
  columns,
  rows,
  rowKey,
  isSelected,
  minWidth,
  compact = false,
}: {
  label: string;
  columns: readonly Column<R>[];
  rows: readonly R[];
  rowKey: (row: R) => string;
  isSelected?: (row: R) => boolean;
  minWidth: number;
  compact?: boolean;
}) {
  const pad = compact ? "px-3 py-1.5" : "px-3 py-3";
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
      <table className="w-full table-fixed border-collapse" style={{ minWidth }}>
        <colgroup>
          {columns.map((column) => (
            <col key={column.header} style={{ width: column.width }} />
          ))}
        </colgroup>
        <thead>
          <tr className="border-b border-border-hairline align-bottom">
            {columns.map((column) => (
              <th
                key={column.header}
                scope="col"
                className={`px-3 py-2.5 ${column.numeric ? "text-right" : "text-left"} ${TYPE.th}`}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const on = isSelected?.(row) ?? false;
            return (
              <tr
                key={rowKey(row)}
                aria-current={on ? "true" : undefined}
                className={`border-t border-border-hairline align-baseline ${on ? "bg-warm-surface" : ""}`}
              >
                {columns.map((column, i) => {
                  const kind = column.numeric
                    ? `text-right ${TYPE.mono} whitespace-nowrap`
                    : `text-left ${TYPE.cell}`;
                  const className = `${pad} ${kind} text-text-primary ${on ? "font-semibold" : "font-normal"}`;
                  return i === 0 ? (
                    <th key={column.header} scope="row" className={className}>
                      {column.cell(row)}
                    </th>
                  ) : (
                    <td key={column.header} className={className}>
                      {column.cell(row)}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
