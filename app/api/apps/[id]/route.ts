import { z } from "zod";
import { requireUser } from "@/lib/current-user";
import { deleteOwnedApp, setAppStatus } from "@/lib/published-apps";

const statusSchema = z.object({
  status: z.enum(["published", "unpublished"]),
});

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  try {
    const currentUser = await requireUser(request.headers);
    const parsed = statusSchema.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json({ error: "状态不合法" }, { status: 400 });
    }
    const { id } = await params;
    const updated = await setAppStatus(currentUser.id, id, parsed.data.status);
    return updated
      ? Response.json({ ok: true })
      : Response.json({ error: "作品不存在" }, { status: 404 });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return Response.json({ error: "请先登录" }, { status: 401 });
    }
    return Response.json({ error: "操作失败" }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    const currentUser = await requireUser(request.headers);
    const { id } = await params;
    const deleted = await deleteOwnedApp(currentUser.id, id);
    return deleted
      ? Response.json({ ok: true })
      : Response.json({ error: "作品不存在" }, { status: 404 });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return Response.json({ error: "请先登录" }, { status: 401 });
    }
    return Response.json({ error: "删除失败" }, { status: 500 });
  }
}
