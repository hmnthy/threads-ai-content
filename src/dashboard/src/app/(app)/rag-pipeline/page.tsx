import { MethodClosed, PageHeader } from "@/components/AppBlock";
import { RagPipelineView } from "@/components/RagPipelineView";
import { RAG_SECTIONS } from "@/lib/ragPage";

// Trang "RAG pipeline demo" (ADR-0037 D1; Thy đổi tên 2026-12-11, trước là "visualization"). Server component chỉ vẽ
// đầu trang; file demo tải phía trình duyệt (RagPipelineView) vì engine xếp hạng chạy ở đó (ADR-0037 D3).
export default function RagPipelinePage() {
  return (
    <div className="flex flex-1 flex-col">
      <PageHeader
        eyebrow="Search · Retrieval"
        title="RAG pipeline demo"
        question="For a fixed question, which passages does each retrieval setup rank first, and where does the correct answer land?"
        // copy-reviewer vòng 1 (B1): định nghĩa RAG trước khi dùng, nói rõ trang không có câu trả lời (ADR-0037 D4)
        definition="**RAG** (retrieval-augmented generation) first finds source passages, then has a model write an answer from them; this page shows only the finding step and writes no answer. A **passage** is a piece of a content unit (an opening post plus the follow-up posts its author added), cut by the chunking method you choose. This page illustrates the kind of search planned for the channel’s **knowledge base**: one searchable collection of its content units and the author’s answers to followers. A future chatbot will use it to answer followers."
        // Mốc đóng băng: ADR-0037 D2 (2026-11-05); file demo không ghi ngày này
        chips={["frozen demo data · Nov 5, 2026", "scores precomputed"]}
        sections={RAG_SECTIONS}
      />
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-6 py-10">
        {/* "Method and limits" thu gọn sẵn chỉ trên trang này (ADR-0043 quyết định 1) */}
        <MethodClosed>
          <RagPipelineView />
        </MethodClosed>
      </main>
    </div>
  );
}
