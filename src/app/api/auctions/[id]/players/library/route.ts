import { parseBody, route } from "@/server/api";
import { requireUser } from "@/server/session";
import { addFromLibrarySchema } from "@/lib/validators/auction";
import { addPlayersFromLibrary } from "@/server/services/auctions";

export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser();
  const { ids } = await parseBody(req, addFromLibrarySchema);
  return addPlayersFromLibrary(user.id, (await params).id, ids);
});
