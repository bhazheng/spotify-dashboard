import { Hono } from "hono";
import { HonoEnv } from "../types";
import { secretAuth } from "../middleware/auth";
import {
  handleRestGet,
  handleRestPost,
  handleRestUpdate,
  handleRestDelete,
} from "../rest";

export const restRouter = new Hono<HonoEnv>();

restRouter.use("/rest/*", secretAuth);

restRouter.get("/rest/:table/:id?", async (c) => {
  const table = c.req.param("table");
  const id = c.req.param("id");
  if (!table) {
    return c.json({ error: "Table name is required: /rest/:table" }, 400);
  }
  const url = new URL(c.req.url);
  return handleRestGet(c.env.DB, url, table, id ? decodeURIComponent(id) : undefined);
});

restRouter.post("/rest/:table", async (c) => {
  const table = c.req.param("table");
  if (!table) {
    return c.json({ error: "Table name is required: /rest/:table" }, 400);
  }
  const data = await c.req.json().catch(() => null);
  return handleRestPost(c.env.DB, table, data);
});

restRouter.put("/rest/:table/:id", async (c) => {
  const table = c.req.param("table");
  const id = c.req.param("id");
  if (!id) {
    return c.json({ error: "Record ID is required for update: /rest/:table/:id" }, 400);
  }
  const data = await c.req.json().catch(() => null);
  return handleRestUpdate(c.env.DB, table, decodeURIComponent(id), data);
});

restRouter.patch("/rest/:table/:id", async (c) => {
  const table = c.req.param("table");
  const id = c.req.param("id");
  if (!id) {
    return c.json({ error: "Record ID is required for update: /rest/:table/:id" }, 400);
  }
  const data = await c.req.json().catch(() => null);
  return handleRestUpdate(c.env.DB, table, decodeURIComponent(id), data);
});

restRouter.delete("/rest/:table/:id", async (c) => {
  const table = c.req.param("table");
  const id = c.req.param("id");
  if (!id) {
    return c.json({ error: "Record ID is required for delete: /rest/:table/:id" }, 400);
  }
  return handleRestDelete(c.env.DB, table, decodeURIComponent(id));
});
