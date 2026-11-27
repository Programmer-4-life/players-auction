import { parseBody, route } from "@/server/api";
import { requireUser } from "@/server/session";
import { categorySchema } from "@/lib/validators/library";
import { deleteCategory, updateCategory } from "@/server/services/library";

export const PUT = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  return updateCategory(user.id, id, await parseBody(req, categorySchema));
});

export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  await deleteCategory(user.id, id);
  return { ok: true };
});
