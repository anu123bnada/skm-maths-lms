import type { Metadata } from "next";

import { AdminHeader, Panel } from "@/components/admin/ui";
import { QuestionForm } from "@/components/practice/question-form";
import { isUuid } from "@/lib/admin/form";
import { listGrades, listPapers, listTopics } from "@/lib/practice/admin";
import { requirePortal } from "@/lib/auth/session";

export const metadata: Metadata = { title: "New practice question" };

export default async function NewQuestionPage({
  searchParams,
}: {
  searchParams: Promise<{ topic?: string; paper?: string }>;
}) {
  await requirePortal("admin");
  const query = await searchParams;
  const [grades, topics, papers] = await Promise.all([listGrades(), listTopics(), listPapers()]);

  const topic = isUuid(query.topic) ? topics.find((t) => t.id === query.topic) : undefined;
  const paper = isUuid(query.paper) ? papers.find((p) => p.id === query.paper) : undefined;

  return (
    <div>
      <AdminHeader
        title="New question"
        description="New questions start as drafts. Publish when the options and answer are ready."
        back={{ href: "/admin/practice/questions", label: "Questions" }}
      />
      {topics.length === 0 && (
        <p className="bg-warning/15 text-warning mb-6 rounded-xl px-4 py-3 text-sm font-medium">
          There are no topics yet. Add a topic on the overview page first.
        </p>
      )}
      <Panel>
        <QuestionForm
          grades={grades}
          topics={topics}
          papers={papers}
          defaults={{
            gradeId: paper?.gradeId ?? topic?.gradeId,
            topicId: topic?.id,
            paperId: paper?.id,
          }}
        />
      </Panel>
    </div>
  );
}
