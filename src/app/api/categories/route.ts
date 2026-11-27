import { parseBody, route } from "@/server/api";
import { requireUser } from "@/server/session";
import { categorySchema } from "@/lib/validators/library";
import { createCategory, listCategories } from "@/server/services/library";

export const GET = route(async () => {
  const user = await requireUser();
  return { items: await listCategories(user.id) };
});

export const POST = route(async (req) => {
  const user = await requireUser();
  const data = await parseBody(req, categorySchema);
  return createCategory(user.id, data);
});
