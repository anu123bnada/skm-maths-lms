/**
 * Class ranking for one paper. Only monthly and term papers are ranked: a rank on every daily
 * or weekly quiz would put pressure on children without telling the teacher or the family much.
 * Competition ranking: equal marks share a rank and the next rank is skipped (1, 2, 2, 4).
 * Only graded, published rows take part; absent and not-submitted students have no rank.
 */
export const RANKED_TYPES: readonly string[] = ["monthly", "term"];

export type RankRow = { id: string; marks: number | null };

export function competitionRanks(rows: readonly RankRow[]): Map<string, number> {
  const graded = rows
    .filter((r): r is { id: string; marks: number } => r.marks !== null)
    .sort((a, b) => b.marks - a.marks);
  const ranks = new Map<string, number>();
  graded.forEach((row, index) => {
    const before = graded[index - 1];
    ranks.set(row.id, before && before.marks === row.marks ? ranks.get(before.id)! : index + 1);
  });
  return ranks;
}

type DbLike = {
  from: (table: string) => {
    select: (columns: string) => unknown;
    update: (values: Record<string, unknown>) => unknown;
  };
};

/**
 * Recomputes stored ranks for the published, graded results of one paper (and clears the rest).
 * Called after a save or a publish/unpublish by staff, under the staff member's own session.
 */
export async function recomputePaperRanks(
  supabase: DbLike,
  paper: { classId: string; title: string; examDate: string },
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any;
  const { data } = await db
    .from("results")
    .select("id, marks, mark_status, is_published, assessment_type, class_rank")
    .eq("class_id", paper.classId)
    .eq("title", paper.title)
    .eq("exam_date", paper.examDate);
  const rows = (data ?? []) as {
    id: string;
    marks: number | string | null;
    mark_status: string;
    is_published: boolean;
    assessment_type: string;
    class_rank: number | null;
  }[];
  if (rows.length === 0) return;
  const ranked = RANKED_TYPES.includes(rows[0]!.assessment_type);
  const ranks = ranked
    ? competitionRanks(
        rows
          .filter((r) => r.is_published && r.mark_status === "graded" && r.marks !== null)
          .map((r) => ({ id: r.id, marks: Number(r.marks) })),
      )
    : new Map<string, number>();
  for (const row of rows) {
    const next = ranks.get(row.id) ?? null;
    if (next === row.class_rank) continue;
    await db.from("results").update({ class_rank: next }).eq("id", row.id);
  }
}
